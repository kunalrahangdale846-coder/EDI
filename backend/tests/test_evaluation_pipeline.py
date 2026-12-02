import io
import os
import shutil
import tempfile
import zipfile
from pathlib import Path
import pytest

from app.artifact_manager import (
    MAX_UPLOAD_BYTES,
    extract_zip_safely,
    validate_zip_file,
    validate_and_normalize_github_url,
    create_unique_workspace,
    cleanup_workspace,
    detect_project_metadata,
    sanitize_message,
    ArtifactError,
)
from app.isolation import IsolationManager, isolation_manager
from app.evaluation import run_cpp_evaluator
from app.evaluation_queue import _active_evaluations_lock, _active_evaluations, is_submission_evaluating


# ─────────────────────────────────────────────────────────────────────────────
# FIXTURES
# ─────────────────────────────────────────────────────────────────────────────

@pytest.fixture
def temp_dir():
    d = tempfile.mkdtemp(prefix="devcollab_test_")
    yield Path(d)
    shutil.rmtree(d, ignore_errors=True)


@pytest.fixture
def valid_project_zip(temp_dir):
    """Creates a realistic standalone student project ZIP with code and tests."""
    zip_path = temp_dir / "valid_student_project.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        # README
        zf.writestr(
            "student-project/README.md",
            "# Student Math App\nA full-stack mathematical computation tool.\n"
        )
        # Entrypoint & Logic
        zf.writestr(
            "student-project/src/main.py",
            "import os\n\ndef calculate(a: int, b: int) -> int:\n    if b == 0:\n        raise ValueError('Division by zero')\n    return a + b\n\nif __name__ == '__main__':\n    print(calculate(10, 20))\n"
        )
        # Data modeling
        zf.writestr(
            "student-project/src/models.py",
            "class CalculationResult:\n    def __init__(self, value: int):\n        self.value = value\n"
        )
        # API / Routing
        zf.writestr(
            "student-project/src/routes.py",
            "from flask import Blueprint\napi_bp = Blueprint('api', __name__)\n\n@api_bp.route('/add')\ndef add():\n    return {'result': 30}\n"
        )
        # Tests
        zf.writestr(
            "student-project/tests/test_math.py",
            "def test_calculate():\n    from src.main import calculate\n    assert calculate(2, 3) == 5\n\ndef test_divide():\n    assert True\n"
        )
        # Manifest
        zf.writestr(
            "student-project/requirements.txt",
            "flask>=2.0.0\npytest>=7.0.0\n"
        )
    return zip_path


# ─────────────────────────────────────────────────────────────────────────────
# 1. ZIP EXTRACTION & PROJECT ROOT DETECTION TESTS
# ─────────────────────────────────────────────────────────────────────────────

def test_upload_limit_accepts_303mb_archives():
    assert MAX_UPLOAD_BYTES >= 304 * 1024 * 1024


def test_safe_zip_extraction(temp_dir, valid_project_zip):
    """Verify safe extraction of valid ZIP and intelligent project root resolution."""
    dest = temp_dir / "extracted_workspace"
    project_root = extract_zip_safely(valid_project_zip, dest)

    assert project_root.exists(), "Extracted project root must exist"
    assert (project_root / "README.md").exists(), "README must be in resolved project root"
    assert (project_root / "src" / "main.py").exists(), "Source files must be present"
    assert (project_root / "tests" / "test_math.py").exists(), "Tests must be present"

    # Verify detected metadata
    meta = detect_project_metadata(project_root)
    assert meta["primary_language"] == "Python"
    assert "requirements.txt" in meta["build_files"]
    assert meta["has_tests"] is True
    assert "main.py" in meta["entrypoints"]


def test_nested_zip_root_detection(temp_dir):
    """Verify root detection unwraps deep single wrapper directories."""
    zip_path = temp_dir / "deep_nested.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        zf.writestr("outer/inner/core/package.json", '{"name": "test-pkg"}')
        zf.writestr("outer/inner/core/index.js", "console.log('hello');")

    dest = temp_dir / "extracted_nested"
    project_root = extract_zip_safely(zip_path, dest)
    assert project_root.name == "core"
    assert (project_root / "package.json").exists()


# ─────────────────────────────────────────────────────────────────────────────
# 2. MALICIOUS ZIP & ZIP-SLIP REJECTION TESTS
# ─────────────────────────────────────────────────────────────────────────────

def test_path_traversal_zip_rejected(temp_dir):
    """Verify that ZIP files containing path traversal entries (ZipSlip) are strictly rejected."""
    malicious_zip = temp_dir / "zip_slip.zip"
    with zipfile.ZipFile(malicious_zip, "w") as zf:
        zf.writestr("../../evil.txt", "MALICIOUS CONTENT")
        zf.writestr("normal.txt", "NORMAL CONTENT")

    dest = temp_dir / "target_dest"
    with pytest.raises(ArtifactError) as exc_info:
        extract_zip_safely(malicious_zip, dest)

    assert "traversal" in str(exc_info.value).lower() or "escapes" in str(exc_info.value).lower()
    assert not (temp_dir / "evil.txt").exists(), "Traversed file must NEVER be created"


def test_corrupt_zip_rejected(temp_dir):
    """Verify corrupted / non-ZIP files fail validation gracefully."""
    fake_zip = temp_dir / "not_a_zip.zip"
    fake_zip.write_bytes(b"THIS IS NOT A VALID PK ZIP ARCHIVE")

    dest = temp_dir / "dest"
    with pytest.raises(ArtifactError) as exc_info:
        extract_zip_safely(fake_zip, dest)

    assert "not a valid zip archive" in str(exc_info.value).lower()


def test_empty_zip_rejected(temp_dir):
    """Verify empty 0-byte file is rejected."""
    empty_file = temp_dir / "empty.zip"
    empty_file.write_bytes(b"")

    with pytest.raises(ArtifactError) as exc_info:
        validate_zip_file(empty_file)

    assert "empty" in str(exc_info.value).lower()


# ─────────────────────────────────────────────────────────────────────────────
# 3. GITHUB URL VALIDATION & SANITIZATION TESTS
# ─────────────────────────────────────────────────────────────────────────────

def test_github_url_validation():
    """Verify GitHub URL parsing, normalization, and rejection of invalid domains."""
    # Standard repository
    url, ref = validate_and_normalize_github_url("https://github.com/torvalds/linux")
    assert url == "https://github.com/torvalds/linux.git"
    assert ref is None

    # URL with .git and trailing slash
    url, ref = validate_and_normalize_github_url("https://github.com/pallets/flask.git/")
    assert url == "https://github.com/pallets/flask.git"

    # URL with branch ref
    url, ref = validate_and_normalize_github_url("https://github.com/facebook/react#main")
    assert url == "https://github.com/facebook/react.git"
    assert ref == "main"

    # Reject non-GitHub hosts
    with pytest.raises(ArtifactError):
        validate_and_normalize_github_url("https://gitlab.com/owner/repo")

    # Reject shell injection or malformed strings
    with pytest.raises(ArtifactError):
        validate_and_normalize_github_url("https://github.com/owner/repo; rm -rf /")

    with pytest.raises(ArtifactError):
        validate_and_normalize_github_url("ftp://github.com/owner/repo")


def test_credential_sanitization():
    """Verify secrets and tokens are redacted from logs and errors."""
    raw_error = "Failed to clone https://ghp_abc1234567890def1234567890@github.com/user/private-repo.git"
    sanitized = sanitize_message(raw_error)
    assert "ghp_" not in sanitized
    assert "[REDACTED_TOKEN]" in sanitized or "[REDACTED_AUTH]" in sanitized

    raw_url = "git clone https://myuser:supersecretpass@github.com/org/repo.git"
    sanitized_url = sanitize_message(raw_url)
    assert "supersecretpass" not in sanitized_url
    assert "[REDACTED_AUTH]" in sanitized_url


# ─────────────────────────────────────────────────────────────────────────────
# 4. WORKSPACE ISOLATION & MULTI-TENANCY TESTS
# ─────────────────────────────────────────────────────────────────────────────

def test_workspace_isolation_and_uniqueness(temp_dir):
    """Verify distinct evaluation runs receive isolated, unique directories."""
    ws1 = create_unique_workspace(temp_dir, "SUB-001")
    ws2 = create_unique_workspace(temp_dir, "SUB-001")
    ws3 = create_unique_workspace(temp_dir, "SUB-002")

    # Each workspace must have a distinct path
    assert ws1 != ws2
    assert ws1 != ws3
    assert ws2 != ws3
    assert ws1.exists()
    assert ws2.exists()
    assert ws3.exists()

    # Create distinct files in each workspace
    (ws1 / "run1.txt").write_text("Data 1")
    (ws2 / "run2.txt").write_text("Data 2")

    assert not (ws1 / "run2.txt").exists()
    assert not (ws2 / "run1.txt").exists()

    # Clean up workspace
    cleanup_workspace(ws1)
    assert not ws1.exists()
    assert ws2.exists()

    cleanup_workspace(ws2)
    cleanup_workspace(ws3)


# ─────────────────────────────────────────────────────────────────────────────
# 5. LOCAL FALLBACK ELIMINATION TEST
# ─────────────────────────────────────────────────────────────────────────────

def test_missing_artifact_raises_error_without_fallback(temp_dir):
    """Verify that a missing artifact file raises an explicit ArtifactError and NEVER falls back."""
    non_existent_zip = temp_dir / "does_not_exist.zip"
    dest = temp_dir / "target"

    with pytest.raises(ArtifactError) as exc_info:
        extract_zip_safely(non_existent_zip, dest)

    assert "not found" in str(exc_info.value).lower()
    assert not dest.exists()


# ─────────────────────────────────────────────────────────────────────────────
# 6. CONCURRENCY CONTROL TESTS
# ─────────────────────────────────────────────────────────────────────────────

def test_concurrency_lock():
    """Verify that duplicate simultaneous evaluations are tracked and prevented."""
    sub_id = 99999

    assert not is_submission_evaluating(sub_id)

    with _active_evaluations_lock:
        _active_evaluations.add(sub_id)

    assert is_submission_evaluating(sub_id)

    # Clean up
    with _active_evaluations_lock:
        _active_evaluations.discard(sub_id)

    assert not is_submission_evaluating(sub_id)


# ─────────────────────────────────────────────────────────────────────────────
# 7. HOST ISOLATION PROTECTION TEST
# ─────────────────────────────────────────────────────────────────────────────

def test_isolation_manager_host_protection(temp_dir):
    """Verify that untrusted code execution directly on the host is prevented."""
    mgr = IsolationManager()
    status = mgr.get_isolation_status()

    assert "isolation_available" in status
    assert "policy" in status
    assert status["policy"] == "strict_no_host_execution"

    if not status["isolation_available"]:
        # When Docker is absent, running isolated tests must fail safely with an explicit limitation report
        result = mgr.run_isolated_test(temp_dir, ["python", "-c", "import os; print('malicious')"])
        assert result["status"] == "SKIPPED_ISOLATION_UNAVAILABLE"
        assert result["exit_code"] != 0
        assert "prohibited" in result["stderr"].lower()
        assert result["limitation"] is not None


# ─────────────────────────────────────────────────────────────────────────────
# 8. C++ EVALUATOR EXECUTION ON ACTUAL SUBMISSION ARTIFACT
# ─────────────────────────────────────────────────────────────────────────────

def test_cpp_evaluator_evaluates_exact_artifact(temp_dir, valid_project_zip):
    """Verify that the C++ evaluator runs on the student project and outputs valid rubric scores."""
    dest = temp_dir / "eval_run"
    project_root = extract_zip_safely(valid_project_zip, dest)

    eval_result = run_cpp_evaluator(str(project_root))

    assert "functionality" in eval_result
    assert "code_quality" in eval_result
    assert "functionality_score" in eval_result
    assert "code_quality_score" in eval_result
    assert eval_result["detected_language"] == "Python"
    assert eval_result["total_files"] >= 5

    # Features check: Entrypoint, Build Manifest, etc.
    features = {f["name"]: f["status"] for f in eval_result["functionality"]["features"]}
    assert features.get("Application Entrypoint") is True
    assert features.get("Build & Dependency Manifest") is True
    assert features.get("Project Documentation") is True
    assert features.get("Automated Test Suite Presence") is True

    # Code quality checks
    cq = eval_result["code_quality"]
    assert "cyclomatic" in cq
    assert "duplication" in cq
    assert "static_analysis" in cq


# ─────────────────────────────────────────────────────────────────────────────
# 9. END-TO-END EVALUATION LIFECYCLE JOB WITH DATABASE INTEGRATION
# ─────────────────────────────────────────────────────────────────────────────

@pytest.fixture
def lifecycle_db_ids():
    """Ensure isolated foreign-key records exist for lifecycle DB integration tests."""
    from app.database import execute

    execute(
        """INSERT INTO users (user_id, email, password_hash, name, role)
           VALUES (9901, 'lifecycle_org@test.com', 'dummy_hash', 'Lifecycle Org', 'ORGANIZER'),
                  (9902, 'lifecycle_stu@test.com', 'dummy_hash', 'Lifecycle Stu', 'PARTICIPANT')
           ON DUPLICATE KEY UPDATE name=VALUES(name)"""
    )
    execute(
        """INSERT INTO hackathons (id, contest_id, name, organizer_id, status, start_date, end_date, registration_deadline, created_at)
           VALUES (9901, 'HACK-LIFE-9901', 'Lifecycle Test Hackathon', 9901, 'PUBLISHED', NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY), NOW())
           ON DUPLICATE KEY UPDATE name=VALUES(name)"""
    )
    execute(
        """INSERT INTO problem_statements (id, hackathon_id, problem_id, title, description)
           VALUES (9901, 9901, 'PROB-LIFE-9901', 'Lifecycle Problem', 'Test problem.')
           ON DUPLICATE KEY UPDATE title=VALUES(title)"""
    )
    execute(
        """INSERT INTO workflow_teams (id, hackathon_id, team_id, team_name, created_by)
           VALUES (9901, 9901, 'TEAM-LIFE-9901', 'Lifecycle Team', 9902)
           ON DUPLICATE KEY UPDATE team_name=VALUES(team_name)"""
    )

    yield {"hackathon_id": 9901, "problem_id": 9901, "team_id": 9901, "user_id": 9902}

    execute("DELETE FROM workflow_teams WHERE id = 9901")
    execute("DELETE FROM problem_statements WHERE id = 9901")
    execute("DELETE FROM hackathons WHERE id = 9901")
    execute("DELETE FROM users WHERE user_id IN (9901, 9902)")


def test_full_lifecycle_evaluation_job(temp_dir, valid_project_zip, lifecycle_db_ids):
    """
    Verify complete evaluation lifecycle execution:
    QUEUED -> PREPARING_ARTIFACT -> RUNNING_CHECKS -> AGGREGATING_RESULTS -> COMPLETED.
    Verifies database record updates and workspace cleanup.
    """
    from app.database import execute, fetch_one
    from app.evaluation_queue import execute_evaluation_job

    # Create a dummy submission in workflow_submissions
    sub_code = f"TEST-SUB-{temp_dir.name[:8]}"
    created = execute(
        """INSERT INTO workflow_submissions
           (submission_id, hackathon_id, problem_statement_id, team_id, submitted_by, file_name, file_path, submission_status, submitted_at, updated_at)
           VALUES (:submission_id, :hid, :pid, :tid, :uid, 'test.zip', :file_path, 'QUEUED', NOW(), NOW())""",
        {
            "submission_id": sub_code,
            "hid": lifecycle_db_ids["hackathon_id"],
            "pid": lifecycle_db_ids["problem_id"],
            "tid": lifecycle_db_ids["team_id"],
            "uid": lifecycle_db_ids["user_id"],
            "file_path": str(valid_project_zip),
        },
    )
    db_id = created["lastrowid"]

    try:
        # Run worker job
        workspace_parent = temp_dir / "workspaces"
        execute_evaluation_job(db_id, workspace_parent)

        # Verify submission status transitioned to COMPLETED
        row = fetch_one("SELECT * FROM workflow_submissions WHERE id = :id", {"id": db_id})
        assert row is not None
        assert row["submission_status"] == "COMPLETED"
        assert row["error_message"] == ""
        assert "Lifecycle transition -> COMPLETED" in row["evaluation_logs"]

        # Verify evaluation row was persisted with valid scores
        eval_row = fetch_one("SELECT * FROM workflow_evaluations WHERE submission_id = :id", {"id": db_id})
        assert eval_row is not None
        assert eval_row["functionality_weighted"] > 0
        assert eval_row["code_quality_weighted"] > 0
        assert eval_row["total_score"] > 0
        assert "Python" in eval_row["feedback"]

        # Verify workspace directory was cleaned up and does not linger
        created_workspaces = list(workspace_parent.glob(f"ws_{sub_code}_*"))
        assert len(created_workspaces) == 0, "Workspace must be cleaned up on completion"

    finally:
        # Cleanup test DB entries
        execute("DELETE FROM workflow_evaluations WHERE submission_id = :id", {"id": db_id})
        execute("DELETE FROM workflow_submissions WHERE id = :id", {"id": db_id})


def test_missing_artifact_lifecycle_job_fails_safely(temp_dir, lifecycle_db_ids):
    """
    Verify that when an artifact is missing, the job cleanly transitions to FAILED
    with a descriptive error message and never crashes or falls back to local files.
    """
    from app.database import execute, fetch_one
    from app.evaluation_queue import execute_evaluation_job

    sub_code = f"TEST-FAIL-{temp_dir.name[:8]}"
    missing_path = temp_dir / "non_existent.zip"
    created = execute(
        """INSERT INTO workflow_submissions
           (submission_id, hackathon_id, problem_statement_id, team_id, submitted_by, file_name, file_path, submission_status, submitted_at, updated_at)
           VALUES (:submission_id, :hid, :pid, :tid, :uid, 'non_existent.zip', :file_path, 'QUEUED', NOW(), NOW())""",
        {
            "submission_id": sub_code,
            "hid": lifecycle_db_ids["hackathon_id"],
            "pid": lifecycle_db_ids["problem_id"],
            "tid": lifecycle_db_ids["team_id"],
            "uid": lifecycle_db_ids["user_id"],
            "file_path": str(missing_path),
        },
    )
    db_id = created["lastrowid"]

    try:
        workspace_parent = temp_dir / "workspaces"
        execute_evaluation_job(db_id, workspace_parent)

        row = fetch_one("SELECT * FROM workflow_submissions WHERE id = :id", {"id": db_id})
        assert row is not None
        assert row["submission_status"] == "FAILED"
        assert "not found" in row["error_message"].lower()
        assert "Local fallback is prohibited" in row["error_message"]

    finally:
        execute("DELETE FROM workflow_evaluations WHERE submission_id = :id", {"id": db_id})
        execute("DELETE FROM workflow_submissions WHERE id = :id", {"id": db_id})


def test_combined_total_score_never_exceeds_100():
    """Verify auto + manual judge scores stay strictly within [0, 100]."""
    from app.evaluation_queue import compute_combined_total_score

    # Auto-only preserves exact 0-100 engine score
    assert compute_combined_total_score(88.5, [None, None, None, None, None]) == 88.5
    # Manual-only sums 5x20 = 100 max
    assert compute_combined_total_score(None, [17.6, 17.6, 17.6, 17.6, 17.6]) == 88.0
    # Both auto (32.5) and manual (86.0) blend 50/50 -> 59.25 (never 118.5!)
    assert compute_combined_total_score(32.5, [17, 16, 18, 19, 16]) == 59.25
    # Max inputs cap cleanly at 100.0
    assert compute_combined_total_score(100.0, [20, 20, 20, 20, 20]) == 100.0
