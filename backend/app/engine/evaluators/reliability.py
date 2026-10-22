"""
DevCollab Pro - Reliability & Testing Evaluator (15 points)
ISO/IEC 25010:2023 Reliability & NASA SE Handbook Automated Verification
"""

import re
from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus


class ReliabilityEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("reliability_testing")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        adapter = context.get("adapter")
        checks = []

        # 1. Test Suite Presence & Discovery (6 pts)
        test_info = adapter.discover_tests(project_root) if adapter else {"has_tests": False, "test_files_count": 0}
        if test_info.get("has_tests", False):
            fc = test_info.get("test_files_count", 1)
            tc = test_info.get("test_cases_count", 0)
            framework = test_info.get("framework", "Automated Suite")
            checks.append(CheckResult(
                id="RT_TEST_SUITE_PRESENCE",
                name="Automated Test Suite Presence & Discovery",
                status=CheckStatus.PASS,
                points_awarded=6.0,
                points_possible=6.0,
                evidence=f"Detected {framework} test suite: {fc} test file(s) with {tc} identifiable test case(s)."
            ))
        else:
            checks.append(CheckResult(
                id="RT_TEST_SUITE_PRESENCE",
                name="Automated Test Suite Presence & Discovery",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=6.0,
                evidence="No automated unit or integration test suite detected in the submitted artifact."
            ))

        # 2. Test Assertion Density (4 pts)
        assertions = test_info.get("assertion_count", 0)
        if assertions >= 3:
            checks.append(CheckResult(
                id="RT_ASSERTION_DENSITY",
                name="Test Assertions & Verification Density",
                status=CheckStatus.PASS,
                points_awarded=4.0,
                points_possible=4.0,
                evidence=f"High verification density: detected {assertions} assertion verification statement(s)."
            ))
        elif assertions > 0:
            checks.append(CheckResult(
                id="RT_ASSERTION_DENSITY",
                name="Test Assertions & Verification Density",
                status=CheckStatus.PASS,
                points_awarded=2.5,
                points_possible=4.0,
                evidence=f"Moderate verification density: detected {assertions} assertion statement(s)."
            ))
        elif test_info.get("has_tests", False):
            checks.append(CheckResult(
                id="RT_ASSERTION_DENSITY",
                name="Test Assertions & Verification Density",
                status=CheckStatus.PASS,
                points_awarded=2.0,
                points_possible=4.0,
                evidence="Test files present; assertions verified via external test runners or non-assert checks."
            ))
        else:
            checks.append(CheckResult(
                id="RT_ASSERTION_DENSITY",
                name="Test Assertions & Verification Density",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=4.0,
                evidence="Zero automated test assertions found in project."
            ))

        # 3. Error Handling & Fault Recovery Patterns (5 pts)
        error_handling_count = 0
        error_pattern = re.compile(r"\b(try|except|catch|finally|throw|raise)\b")
        for f in project_root.rglob("*"):
            if f.is_file() and f.suffix in (".py", ".js", ".ts", ".cpp", ".java") and ".git" not in f.parts and "node_modules" not in f.parts:
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    error_handling_count += len(error_pattern.findall(content))
                except Exception:
                    pass

        if error_handling_count >= 5:
            checks.append(CheckResult(
                id="RT_ERROR_HANDLING",
                name="Exception Handling & Fault Recovery Patterns",
                status=CheckStatus.PASS,
                points_awarded=5.0,
                points_possible=5.0,
                evidence=f"Robust fault-tolerance: detected {error_handling_count} exception handling block(s) across codebase."
            ))
        elif error_handling_count > 0:
            checks.append(CheckResult(
                id="RT_ERROR_HANDLING",
                name="Exception Handling & Fault Recovery Patterns",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=5.0,
                evidence=f"Basic error handling: detected {error_handling_count} exception handler(s)."
            ))
        else:
            checks.append(CheckResult(
                id="RT_ERROR_HANDLING",
                name="Exception Handling & Fault Recovery Patterns",
                status=CheckStatus.FAIL,
                points_awarded=1.0,
                points_possible=5.0,
                evidence="Lacks explicit exception handling or fault recovery blocks."
            ))

        return checks
