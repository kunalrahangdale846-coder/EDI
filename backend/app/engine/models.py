"""
DevCollab Pro - Evaluation Engine Structured Data Models
Defines type-safe schemas for checks, criteria evaluations, and overall assessment reports.
"""

from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Dict, Any, List, Optional


class CheckStatus(str, Enum):
    PASS = "PASS"
    FAIL = "FAIL"
    SKIPPED = "SKIPPED"
    UNAVAILABLE = "UNAVAILABLE"
    ERROR = "ERROR"
    TIMEOUT = "TIMEOUT"


class ExecutionStatus(str, Enum):
    PASS = "PASS"
    FAIL = "FAIL"
    NOT_TESTED = "NOT_TESTED"
    UNSUPPORTED = "UNSUPPORTED"
    ERROR = "ERROR"
    TIMEOUT = "TIMEOUT"


@dataclass
class CheckResult:
    id: str
    name: str
    status: CheckStatus
    points_awarded: float
    points_possible: float
    evidence: str
    file: Optional[str] = None
    line: Optional[int] = None
    metric_value: Optional[Any] = None

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["status"] = self.status.value
        return d


@dataclass
class CriterionResult:
    criterion_id: str
    name: str
    rubric_version: str
    standards: List[str]
    execution_status: ExecutionStatus
    max_points: float
    awarded_points: float
    normalized_score: float  # [0.0, 1.0]
    weighted_score: float
    confidence: float  # [0.0, 1.0]
    tool_names: List[str]
    duration_ms: int
    checks_performed: List[CheckResult] = field(default_factory=list)
    passed_checks: List[str] = field(default_factory=list)
    failed_checks: List[str] = field(default_factory=list)
    skipped_checks: List[str] = field(default_factory=list)
    unavailable_checks: List[str] = field(default_factory=list)
    error_details: Optional[str] = None
    metrics: Dict[str, Any] = field(default_factory=dict)

    @property
    def checks(self) -> List[CheckResult]:
        return self.checks_performed

    def to_dict(self) -> Dict[str, Any]:
        return {
            "criterion_id": self.criterion_id,
            "name": self.name,
            "rubric_version": self.rubric_version,
            "standards": self.standards,
            "execution_status": self.execution_status.value,
            "max_points": round(self.max_points, 2),
            "awarded_points": round(self.awarded_points, 2),
            "normalized_score": round(self.normalized_score, 4),
            "weighted_score": round(self.weighted_score, 2),
            "confidence": round(self.confidence, 2),
            "tool_names": self.tool_names,
            "duration_ms": self.duration_ms,
            "checks_performed": [c.to_dict() for c in self.checks_performed],
            "passed_checks": self.passed_checks,
            "failed_checks": self.failed_checks,
            "skipped_checks": self.skipped_checks,
            "unavailable_checks": self.unavailable_checks,
            "error_details": self.error_details,
            "metrics": self.metrics,
        }


@dataclass
class EvaluationReport:
    submission_id: str
    rubric_version: str
    timestamp: str
    artifact_identity: Dict[str, Any]
    total_score: float
    total_possible: float
    status: str
    criteria: Dict[str, CriterionResult] = field(default_factory=dict)
    summary_feedback: str = ""
    tool_manifest: Dict[str, str] = field(default_factory=dict)
    isolation_status: Dict[str, Any] = field(default_factory=dict)
    unresolved_limitations: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "submission_id": self.submission_id,
            "rubric_version": self.rubric_version,
            "timestamp": self.timestamp,
            "artifact_identity": self.artifact_identity,
            "total_score": round(self.total_score, 2),
            "total_possible": round(self.total_possible, 2),
            "status": self.status,
            "criteria": {k: v.to_dict() for k, v in self.criteria.items()},
            "summary_feedback": self.summary_feedback,
            "tool_manifest": self.tool_manifest,
            "isolation_status": self.isolation_status,
            "unresolved_limitations": self.unresolved_limitations,
        }
