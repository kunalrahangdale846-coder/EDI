"""
DevCollab Pro - Security & Vulnerability Analysis Evaluator (10 points)
OWASP ASVS v4.0.3 & ISO/IEC 25010:2023 Security Characteristic
Performs static pattern-based analysis ONLY. No untrusted code is executed on the host.
"""

import re
from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus

# Hardcoded secrets pattern: keys, passwords, tokens explicitly assigned
SECRET_PATTERN = re.compile(
    r"(?:password|passwd|pwd|secret|api_key|apikey|token|auth_token|private_key|access_key)\s*=\s*['\"][^'\"]{6,}['\"]",
    re.IGNORECASE,
)

# Shell injection: shell=True, subprocess, os.system with variable arguments
SHELL_INJECTION_PATTERN = re.compile(
    r"(?:subprocess\.(?:call|run|Popen|check_output)|os\.system)\s*\([^)]*shell\s*=\s*True",
    re.IGNORECASE,
)

# SQL injection-prone raw concatenation patterns
SQL_CONCAT_PATTERN = re.compile(
    r"(?:execute|query|cursor\.execute)\s*\(\s*[\"'].*?[\"']\s*\+",
    re.IGNORECASE,
)

# Insecure functions (eval, exec, pickle.loads without verification)
UNSAFE_FUNCTION_PATTERN = re.compile(
    r"\b(?:eval\s*\(|exec\s*\(|pickle\.loads\s*\(|marshal\.loads\s*\(|__import__\s*\()",
    re.IGNORECASE,
)

# Hardcoded secret-looking tokens (ghp_, ghio_, sk-, etc.)
TOKEN_PATTERN = re.compile(
    r"['\"](?:ghp_|gho_|ghs_|github_pat_|sk-|AKIA|AIza|eyJ)[A-Za-z0-9_\-]{16,}['\"]"
)


def _scan_source_files(project_root: Path, pattern: re.Pattern) -> List[Dict[str, Any]]:
    findings = []
    for f in project_root.rglob("*"):
        if not f.is_file():
            continue
        if f.suffix not in (".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".cpp", ".c", ".env.example"):
            continue
        if any(skip in f.parts for skip in (".git", "node_modules", "dist", "build", "__pycache__")):
            continue
        if f.name.endswith(".env"):
            continue
        try:
            content = f.read_text(encoding="utf-8", errors="replace")
            for match in pattern.finditer(content):
                line_num = content[:match.start()].count("\n") + 1
                findings.append({
                    "file": str(f.relative_to(project_root)),
                    "line": line_num,
                    "snippet": match.group()[:80]
                })
        except Exception:
            pass
    return findings


class SecurityEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("security_checks")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        checks = []

        # 1. Absence of Hardcoded Secrets (4 pts)
        secret_findings = _scan_source_files(project_root, SECRET_PATTERN)
        token_findings = _scan_source_files(project_root, TOKEN_PATTERN)
        all_secret_findings = secret_findings + token_findings

        if not all_secret_findings:
            checks.append(CheckResult(
                id="SEC_NO_HARDCODED_SECRETS",
                name="Absence of Hardcoded Secrets, Keys, and Tokens",
                status=CheckStatus.PASS,
                points_awarded=4.0,
                points_possible=4.0,
                evidence="Static scan found no hardcoded passwords, API keys, or authentication tokens."
            ))
        else:
            f0 = all_secret_findings[0]
            checks.append(CheckResult(
                id="SEC_NO_HARDCODED_SECRETS",
                name="Absence of Hardcoded Secrets, Keys, and Tokens",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=4.0,
                evidence=f"OWASP ASVS V14.3: Detected {len(all_secret_findings)} potential hardcoded secret(s). "
                         f"First occurrence: {f0['file']}:{f0['line']}",
                file=f0["file"],
                line=f0["line"]
            ))

        # 2. Absence of Shell/SQL Injection Patterns (3 pts)
        shell_findings = _scan_source_files(project_root, SHELL_INJECTION_PATTERN)
        sql_findings = _scan_source_files(project_root, SQL_CONCAT_PATTERN)

        if not shell_findings and not sql_findings:
            checks.append(CheckResult(
                id="SEC_INJECTION_DEFENSE",
                name="Absence of Shell/SQL Injection Patterns",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=3.0,
                evidence="Static scan found no shell=True subprocess calls or raw SQL string concatenation patterns."
            ))
        else:
            count = len(shell_findings) + len(sql_findings)
            first = (shell_findings or sql_findings)[0]
            checks.append(CheckResult(
                id="SEC_INJECTION_DEFENSE",
                name="Absence of Shell/SQL Injection Patterns",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=3.0,
                evidence=f"OWASP ASVS V5.3: Detected {count} injection-prone pattern(s). "
                         f"First: {first['file']}:{first['line']} — {first['snippet']}",
                file=first["file"],
                line=first["line"]
            ))

        # 3. Secure Config & Safe Function Usage (3 pts)
        unsafe_findings = _scan_source_files(project_root, UNSAFE_FUNCTION_PATTERN)

        # Check for .env file usage (good practice)
        uses_dotenv = (
            any(project_root.rglob(".env.example"))
            or any("dotenv" in f.read_text(encoding="utf-8", errors="replace")
                   for f in list(project_root.rglob("requirements.txt"))[:1])
        )

        if not unsafe_findings and uses_dotenv:
            checks.append(CheckResult(
                id="SEC_CONFIG_HYGIENE",
                name="Secure Configuration & Safe Function Usage",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=3.0,
                evidence="No unsafe function calls (eval/exec/pickle.loads) detected. Environment variable configuration pattern in use."
            ))
        elif not unsafe_findings:
            checks.append(CheckResult(
                id="SEC_CONFIG_HYGIENE",
                name="Secure Configuration & Safe Function Usage",
                status=CheckStatus.PASS,
                points_awarded=2.0,
                points_possible=3.0,
                evidence="No unsafe function calls detected. Recommend using .env files for configuration management."
            ))
        else:
            f0 = unsafe_findings[0]
            checks.append(CheckResult(
                id="SEC_CONFIG_HYGIENE",
                name="Secure Configuration & Safe Function Usage",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=3.0,
                evidence=f"OWASP ASVS V5.2: Detected {len(unsafe_findings)} unsafe function call(s) (eval/exec/pickle.loads). "
                         f"First: {f0['file']}:{f0['line']}",
                file=f0["file"],
                line=f0["line"]
            ))

        return checks
