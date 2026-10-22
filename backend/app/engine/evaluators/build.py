"""
DevCollab Pro - Build & Execution Evaluator (15 points)
ISO/IEC 25010:2023 Portability & NASA SE Handbook Configuration Baseline
"""

from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus


class BuildEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("build_execution")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        adapter = context.get("adapter")
        checks = []

        # 1. Source File Syntactic Validity (6 pts)
        syntax_res = adapter.analyze_syntax(project_root) if adapter else {"valid": True, "syntax_errors": [], "files_parsed": 0}
        if syntax_res.get("valid", True) and syntax_res.get("files_parsed", 0) > 0:
            parsed = syntax_res.get("files_parsed", 0)
            checks.append(CheckResult(
                id="BE_SYNTAX_VALIDITY",
                name="Source File Syntactic Validity (Parseable AST)",
                status=CheckStatus.PASS,
                points_awarded=6.0,
                points_possible=6.0,
                evidence=f"All {parsed} source file(s) parsed cleanly into valid AST without syntax errors."
            ))
        elif syntax_res.get("syntax_errors"):
            err = syntax_res["syntax_errors"][0]
            checks.append(CheckResult(
                id="BE_SYNTAX_VALIDITY",
                name="Source File Syntactic Validity (Parseable AST)",
                status=CheckStatus.FAIL,
                points_awarded=1.0,
                points_possible=6.0,
                evidence=f"Syntax error detected in {err.get('file', 'source')}: {err.get('error', 'Syntax error')}",
                file=err.get("file"),
                line=err.get("line")
            ))
        else:
            checks.append(CheckResult(
                id="BE_SYNTAX_VALIDITY",
                name="Source File Syntactic Validity (Parseable AST)",
                status=CheckStatus.PASS,
                points_awarded=4.0,
                points_possible=6.0,
                evidence="Minimal source files parsed."
            ))

        # 2. Manifest Validity & Pinned Versions (5 pts)
        manifests = adapter.discover_manifests(project_root) if adapter else []
        if manifests:
            has_pinned = any(m.get("has_pinned_versions", False) for m in manifests)
            if has_pinned:
                checks.append(CheckResult(
                    id="BE_MANIFEST_HYGIENE",
                    name="Manifest Validity & Pinned Versions",
                    status=CheckStatus.PASS,
                    points_awarded=5.0,
                    points_possible=5.0,
                    evidence=f"Project manifest {manifests[0]['name']} specifies version locks / pinned dependencies."
                ))
            else:
                checks.append(CheckResult(
                    id="BE_MANIFEST_HYGIENE",
                    name="Manifest Validity & Pinned Versions",
                    status=CheckStatus.PASS,
                    points_awarded=3.5,
                    points_possible=5.0,
                    evidence=f"Project manifest {manifests[0]['name']} is present, but lacks explicit version pins (unpinned dependencies)."
                ))
        else:
            checks.append(CheckResult(
                id="BE_MANIFEST_HYGIENE",
                name="Manifest Validity & Pinned Versions",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=5.0,
                evidence="No build manifest found."
            ))

        # 3. Build / Task Scripts (4 pts)
        build_scripts = []
        for name in ("package.json", "Makefile", "CMakeLists.txt", "Dockerfile", "build.sh", "run.sh", "docker-compose.yml"):
            if (project_root / name).exists():
                build_scripts.append(name)

        if build_scripts:
            checks.append(CheckResult(
                id="BE_BUILD_SCRIPT",
                name="Build / Task Script Presence",
                status=CheckStatus.PASS,
                points_awarded=4.0,
                points_possible=4.0,
                evidence=f"Detected automated build / container definitions: {', '.join(build_scripts[:3])}"
            ))
        else:
            checks.append(CheckResult(
                id="BE_BUILD_SCRIPT",
                name="Build / Task Script Presence",
                status=CheckStatus.FAIL,
                points_awarded=1.0,
                points_possible=4.0,
                evidence="No build script, Makefile, Dockerfile, or task runner configuration found."
            ))

        return checks
