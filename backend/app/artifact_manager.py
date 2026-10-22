import os
import re
import shutil
import stat
import subprocess
import tempfile
import uuid
import zipfile
from pathlib import Path
from typing import Optional, Tuple

MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # 500 MB
MAX_EXTRACTED_BYTES = 1024 * 1024 * 1024  # 1 GB
MAX_COMPRESSION_RATIO = 100  # Zip bomb prevention

GITHUB_URL_REGEX = re.compile(
    r"^https://github\.com/([a-zA-Z0-9_.-]+)/([a-zA-Z0-9_.-]+?)(?:\.git)?(?:#(.*))?$"
)


class ArtifactError(Exception):
    """Raised when an artifact cannot be retrieved, extracted, or validated."""
    pass


def remove_readonly(func, path, exc_info):
    """Clear the readonly bit and reattempt removal (common on Windows with .git objects)."""
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except Exception:
        pass


def cleanup_workspace(workspace: Path) -> None:
    """Safely and thoroughly delete a workspace directory and its contents."""
    if workspace and workspace.exists():
        try:
            shutil.rmtree(workspace, onerror=remove_readonly)
        except Exception:
            pass


def create_unique_workspace(base_dir: Path, submission_id: str) -> Path:
    """Create a unique, isolated workspace directory for a specific evaluation run."""
    unique_suffix = uuid.uuid4().hex[:8]
    workspace = base_dir / f"ws_{submission_id}_{unique_suffix}"
    workspace.mkdir(parents=True, exist_ok=True)
    return workspace


def sanitize_message(msg: str) -> str:
    """Remove any potential tokens or credentials from log and error messages."""
    # Redact GitHub tokens (ghp_..., gho_..., github_pat_...)
    msg = re.sub(r"(gh[pous]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{22,})", "[REDACTED_TOKEN]", msg)
    # Redact URL embedded credentials (https://user:token@github.com/...)
    msg = re.sub(r"https?://[^:@/\s]+:[^@/\s]+@", "https://[REDACTED_AUTH]@", msg)
    return msg


def validate_zip_file(zip_path: Path) -> None:
    """Validate archive integrity, header magic bytes, and size."""
    if not zip_path.exists():
        raise ArtifactError(f"Submission ZIP not found: {zip_path.name}")
    
    file_size = zip_path.stat().st_size
    if file_size == 0:
        raise ArtifactError("Submitted ZIP file is empty (0 bytes).")
    if file_size > MAX_UPLOAD_BYTES:
        max_size_mb = MAX_UPLOAD_BYTES / (1024 * 1024)
        raise ArtifactError(
            f"Submitted ZIP file exceeds maximum allowed size "
            f"({file_size / (1024 * 1024):.1f} MB > {max_size_mb:.0f} MB)."
        )

    # Verify standard ZIP header magic bytes (PK\x03\x04, PK\x05\x06 for empty, or PK\x07\x08 for spanned)
    try:
        with zip_path.open("rb") as f:
            header = f.read(4)
            if not header.startswith(b"PK"):
                raise ArtifactError("Uploaded file is not a valid ZIP archive (missing PK signature).")
    except OSError as e:
        raise ArtifactError(f"Cannot read uploaded archive: {e}") from e

    try:
        with zipfile.ZipFile(zip_path, "r") as archive:
            corrupt = archive.testzip()
            if corrupt:
                raise ArtifactError(f"ZIP archive is corrupted; failed CRC check on: {corrupt}")
    except zipfile.BadZipFile as e:
        raise ArtifactError(f"Invalid or corrupted ZIP archive: {e}") from e


def extract_zip_safely(zip_path: Path, destination: Path) -> Path:
    """
    Safely extract a ZIP archive into destination.
    Rejects path traversal, absolute paths, unsafe symlinks, and zip bombs.
    Extracts purely as data without executing any files.
    Returns the resolved project root.
    """
    validate_zip_file(zip_path)
    dest_resolved = destination.resolve()
    dest_resolved.mkdir(parents=True, exist_ok=True)

    total_extracted_size = 0

    with zipfile.ZipFile(zip_path, "r") as archive:
        infolist = archive.infolist()
        if not infolist:
            raise ArtifactError("ZIP archive contains no files.")

        for member in infolist:
            filename = member.filename
            
            # 1. Reject absolute paths
            if Path(filename).is_absolute() or filename.startswith(("/", "\\")):
                raise ArtifactError(f"ZIP contains unsafe absolute path entry: {filename}")

            # 2. Reject path traversal
            parts = Path(filename).parts
            if ".." in parts:
                raise ArtifactError(f"ZIP contains path traversal entry ('..'): {filename}")

            # 3. Check resolved path stays strictly within destination
            target_path = (dest_resolved / filename).resolve()
            if not str(target_path).startswith(str(dest_resolved)):
                raise ArtifactError(f"ZIP entry escapes target directory: {filename}")

            # 4. Zip bomb checks
            total_extracted_size += member.file_size
            if total_extracted_size > MAX_EXTRACTED_BYTES:
                max_size_mb = MAX_EXTRACTED_BYTES / (1024 * 1024)
                raise ArtifactError(
                    f"Extracted project size exceeds limit "
                    f"({total_extracted_size / (1024 * 1024):.1f} MB > {max_size_mb:.0f} MB)."
                )

            if member.compress_size > 0 and (member.file_size / member.compress_size) > MAX_COMPRESSION_RATIO and member.file_size > 1024 * 1024:
                raise ArtifactError(f"Suspicious compression ratio detected in entry: {filename}")

        # Extract all entries safely
        archive.extractall(dest_resolved)

    return find_project_root(dest_resolved)


def validate_and_normalize_github_url(url: str) -> Tuple[str, Optional[str]]:
    """
    Validate and normalize a GitHub repository URL.
    Returns (normalized_clean_clone_url, optional_revision_ref).
    Rejects malformed, non-GitHub, or injection-prone URLs.
    """
    if not url or not isinstance(url, str):
        raise ArtifactError("A valid GitHub repository URL is required.")

    trimmed = url.strip()
    ref = None
    if "#" in trimmed:
        trimmed, ref = trimmed.split("#", 1)
        ref = ref.strip() or None

    trimmed = trimmed.rstrip("/")
    if trimmed.endswith(".git"):
        trimmed = trimmed[:-4].rstrip("/")

    match = re.match(r"^https://github\.com/([a-zA-Z0-9_.-]+)/([a-zA-Z0-9_.-]+)$", trimmed)
    if not match:
        raise ArtifactError(
            "Invalid GitHub URL format. Expected: https://github.com/owner/repository (e.g. https://github.com/torvalds/linux)"
        )

    owner, repo = match.groups()
    normalized_url = f"https://github.com/{owner}/{repo}.git"
    return normalized_url, ref


def clone_github_repo(repo_url: str, destination: Path, specified_ref: Optional[str] = None) -> Tuple[Path, str]:
    """
    Clone a public (or authenticated) GitHub repository into destination.
    Uses --depth 1 for speed and isolation.
    Returns (project_root, commit_sha).
    Never exposes tokens or credentials in exceptions or logs.
    """
    clean_url, url_ref = validate_and_normalize_github_url(repo_url)
    ref_to_use = specified_ref or url_ref

    dest_resolved = destination.resolve()
    dest_resolved.mkdir(parents=True, exist_ok=True)

    # Optional GitHub token for private repositories from environment
    github_token = os.environ.get("GITHUB_TOKEN", "").strip()
    clone_url = clean_url
    if github_token:
        # Format: https://x-access-token:<token>@github.com/...
        clone_url = clean_url.replace("https://github.com/", f"https://x-access-token:{github_token}@github.com/")

    # Setup isolated git command
    clone_cmd = ["git", "clone", "--depth", "1"]
    if ref_to_use:
        clone_cmd.extend(["--branch", ref_to_use])
    clone_cmd.extend([clone_url, str(dest_resolved)])

    # Isolate git environment (prevent using user git config or prompts)
    git_env = os.environ.copy()
    git_env["GIT_TERMINAL_PROMPT"] = "0"
    git_env["GIT_ASKPASS"] = "echo"

    try:
        completed = subprocess.run(
            clone_cmd,
            capture_output=True,
            text=True,
            timeout=45,
            check=False,
            env=git_env,
        )
        if completed.returncode != 0:
            err_msg = sanitize_message(completed.stderr or completed.stdout or "git clone failed")
            raise ArtifactError(f"Failed to clone repository: {err_msg}")

        # Resolve immutable commit SHA
        sha_cmd = ["git", "-C", str(dest_resolved), "rev-parse", "HEAD"]
        sha_proc = subprocess.run(sha_cmd, capture_output=True, text=True, timeout=10, check=False)
        commit_sha = sha_proc.stdout.strip() if sha_proc.returncode == 0 else "unknown"

        # Remove the internal .git folder or lock files to prevent git pollution in analysis
        git_dir = dest_resolved / ".git"
        if git_dir.exists():
            cleanup_workspace(git_dir)

        project_root = find_project_root(dest_resolved)
        return project_root, commit_sha

    except subprocess.TimeoutExpired as e:
        cleanup_workspace(dest_resolved)
        raise ArtifactError("Repository retrieval timed out after 45 seconds.") from e
    except ArtifactError:
        cleanup_workspace(dest_resolved)
        raise
    except Exception as e:
        cleanup_workspace(dest_resolved)
        safe_err = sanitize_message(str(e))
        raise ArtifactError(f"Unexpected error retrieving repository: {safe_err}") from e


def find_project_root(extracted_dir: Path) -> Path:
    """
    Intelligently find the primary project root.
    If the archive unzipped into a single wrapper folder (e.g. 'my-repo-main/'),
    unwraps down to that folder.
    """
    current = extracted_dir
    for _ in range(3):
        entries = [
            p for p in current.iterdir()
            if not p.name.startswith("__MACOSX") and p.name not in (".git", ".DS_Store")
        ]
        if len(entries) == 1 and entries[0].is_dir():
            current = entries[0]
        else:
            break
    return current


def detect_project_metadata(project_root: Path) -> dict:
    """
    Identify language, build configurations, and test suites in the submitted project root.
    """
    metadata = {
        "primary_language": "Unknown",
        "build_files": [],
        "test_frameworks": [],
        "entrypoints": [],
        "has_tests": False,
    }

    # Detect files
    py_files = list(project_root.rglob("*.py"))
    js_files = list(project_root.rglob("*.js")) + list(project_root.rglob("*.jsx")) + list(project_root.rglob("*.ts")) + list(project_root.rglob("*.tsx"))
    cpp_files = list(project_root.rglob("*.cpp")) + list(project_root.rglob("*.c")) + list(project_root.rglob("*.hpp")) + list(project_root.rglob("*.h"))
    java_files = list(project_root.rglob("*.java"))

    counts = {
        "Python": len(py_files),
        "JavaScript/TypeScript": len(js_files),
        "C++": len(cpp_files),
        "Java": len(java_files),
    }
    primary = max(counts, key=counts.get)
    if counts[primary] > 0:
        metadata["primary_language"] = primary

    # Build files
    manifests = [
        "requirements.txt", "Pipfile", "pyproject.toml", "setup.py",
        "package.json", "CMakeLists.txt", "Makefile", "pom.xml", "build.gradle"
    ]
    for m in manifests:
        if list(project_root.rglob(m)):
            metadata["build_files"].append(m)

    # Test suites
    test_patterns = ["*test*.py", "*test*.js", "*spec*.js", "*_test.cpp", "Test*.java"]
    test_files = []
    for pat in test_patterns:
        test_files.extend(list(project_root.rglob(pat)))
    if test_files:
        metadata["has_tests"] = True
        metadata["test_frameworks"] = list({p.suffix for p in test_files})

    # Common entrypoints
    for ep in ["main.py", "app.py", "index.js", "server.js", "main.cpp", "App.jsx"]:
        if list(project_root.rglob(ep)):
            metadata["entrypoints"].append(ep)

    return metadata
