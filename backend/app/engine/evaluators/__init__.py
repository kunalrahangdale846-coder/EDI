"""
DevCollab Pro - Evaluator Registry
"""

from .functional import FunctionalEvaluator
from .build import BuildEvaluator
from .reliability import ReliabilityEvaluator
from .performance import PerformanceEvaluator
from .security import SecurityEvaluator
from .code_quality import CodeQualityEvaluator
from .documentation import DocumentationEvaluator

EVALUATOR_REGISTRY = {
    "functional_correctness": FunctionalEvaluator,
    "build_execution": BuildEvaluator,
    "reliability_testing": ReliabilityEvaluator,
    "performance_resource": PerformanceEvaluator,
    "security_checks": SecurityEvaluator,
    "code_quality_maintainability": CodeQualityEvaluator,
    "documentation_setup": DocumentationEvaluator,
}

__all__ = [
    "FunctionalEvaluator", "BuildEvaluator", "ReliabilityEvaluator",
    "PerformanceEvaluator", "SecurityEvaluator", "CodeQualityEvaluator",
    "DocumentationEvaluator", "EVALUATOR_REGISTRY",
]
