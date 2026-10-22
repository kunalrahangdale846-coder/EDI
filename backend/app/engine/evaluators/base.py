"""
DevCollab Pro - Base Evaluator Interface
"""

import time
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Dict, Any, List
from ..models import CriterionResult, CheckResult, CheckStatus, ExecutionStatus
from ..rubric import RUBRIC_DEFINITIONS


class BaseEvaluator(ABC):
    def __init__(self, criterion_id: str):
        if criterion_id not in RUBRIC_DEFINITIONS:
            raise ValueError(f"Unknown criterion ID: {criterion_id}")
        self.def_data = RUBRIC_DEFINITIONS[criterion_id]
        self.criterion_id = criterion_id
        self.name = self.def_data["name"]
        self.max_points = self.def_data["max_points"]
        self.standards = self.def_data["standards"]

    @abstractmethod
    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        """Perform specific deterministic checks on the project root and return CheckResult list."""
        pass

    def evaluate(self, project_root: Path, context: Dict[str, Any]) -> CriterionResult:
        """Execute evaluation, compute normalized scores, and wrap in CriterionResult."""
        start_time = time.time()
        tool_names = context.get("tool_names", ["devcollab-ast-engine"])

        try:
            checks = self.run_checks(project_root, context)
            duration_ms = int((time.time() - start_time) * 1000)

            awarded = sum(c.points_awarded for c in checks)
            possible = sum(c.points_possible for c in checks)
            possible = possible if possible > 0 else self.max_points

            # Scale to max_points if check sum differs
            scale = self.max_points / possible if possible > 0 else 1.0
            final_awarded = min(self.max_points, awarded * scale)
            normalized = final_awarded / self.max_points if self.max_points > 0 else 0.0

            passed = [c.name for c in checks if c.status == CheckStatus.PASS]
            failed = [c.name for c in checks if c.status == CheckStatus.FAIL]
            skipped = [c.name for c in checks if c.status == CheckStatus.SKIPPED]
            unavailable = [c.name for c in checks if c.status == CheckStatus.UNAVAILABLE]

            status = ExecutionStatus.PASS if len(passed) > 0 and len(failed) == 0 else (
                ExecutionStatus.PASS if final_awarded >= (self.max_points * 0.6) else ExecutionStatus.FAIL
            )

            return CriterionResult(
                criterion_id=self.criterion_id,
                name=self.name,
                rubric_version="2.0.0",
                standards=self.standards,
                execution_status=status,
                max_points=self.max_points,
                awarded_points=final_awarded,
                normalized_score=normalized,
                weighted_score=final_awarded,  # 1:1 since weights sum to 100%
                confidence=0.95,
                tool_names=tool_names,
                duration_ms=duration_ms,
                checks_performed=checks,
                passed_checks=passed,
                failed_checks=failed,
                skipped_checks=skipped,
                unavailable_checks=unavailable,
                error_details=None,
                metrics={"checks_count": len(checks), "passed_count": len(passed)}
            )

        except Exception as e:
            duration_ms = int((time.time() - start_time) * 1000)
            return CriterionResult(
                criterion_id=self.criterion_id,
                name=self.name,
                rubric_version="2.0.0",
                standards=self.standards,
                execution_status=ExecutionStatus.ERROR,
                max_points=self.max_points,
                awarded_points=0.0,
                normalized_score=0.0,
                weighted_score=0.0,
                confidence=0.0,
                tool_names=tool_names,
                duration_ms=duration_ms,
                checks_performed=[],
                passed_checks=[],
                failed_checks=[],
                skipped_checks=[],
                unavailable_checks=[],
                error_details=str(e),
                metrics={"error": str(e)}
            )
