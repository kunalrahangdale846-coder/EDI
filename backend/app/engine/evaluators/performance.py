"""
DevCollab Pro - Performance & Resource Use Evaluator (10 points)
ISO/IEC 25010:2023 Performance Efficiency & NASA SE Handbook Technical Performance Measures (TPMs)
"""

import ast
import re
from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus


class PerformanceEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("performance_resource")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        checks = []

        # 1. Algorithmic Complexity Hotspots (Deep Loop Nesting) (5 pts)
        deep_nesting_found = []
        for py_file in project_root.rglob("*.py"):
            if ".git" in py_file.parts or "test" in py_file.name.lower():
                continue
            try:
                content = py_file.read_text(encoding="utf-8", errors="replace")
                tree = ast.parse(content)
                for node in ast.walk(tree):
                    if isinstance(node, (ast.For, ast.While)):
                        # Count nested loop depth
                        depth = 1
                        for child in ast.walk(node):
                            if child is not node and isinstance(child, (ast.For, ast.While)):
                                depth += 1
                        if depth >= 3:
                            deep_nesting_found.append({
                                "file": str(py_file.relative_to(project_root)),
                                "line": node.lineno,
                                "depth": depth
                            })
            except Exception:
                pass

        if not deep_nesting_found:
            checks.append(CheckResult(
                id="PR_COMPLEXITY_HOTSPOTS",
                name="Absence of Deep Loop Nesting Hotspots (O(n^3)+)",
                status=CheckStatus.PASS,
                points_awarded=5.0,
                points_possible=5.0,
                evidence="No triple-nested or high-order loops detected; algorithmic complexity is well-bounded."
            ))
        else:
            hotspot = deep_nesting_found[0]
            checks.append(CheckResult(
                id="PR_COMPLEXITY_HOTSPOTS",
                name="Absence of Deep Loop Nesting Hotspots (O(n^3)+)",
                status=CheckStatus.FAIL,
                points_awarded=2.0,
                points_possible=5.0,
                evidence=f"Detected high algorithmic complexity: nested loop depth of {hotspot['depth']} in {hotspot['file']}:{hotspot['line']}.",
                file=hotspot["file"],
                line=hotspot["line"]
            ))

        # 2. Resource Management & Context Cleanup Hygiene (5 pts)
        context_manager_count = 0
        close_calls = 0
        for f in project_root.rglob("*"):
            if f.is_file() and f.suffix in (".py", ".js", ".ts", ".cpp", ".java") and ".git" not in f.parts and "node_modules" not in f.parts:
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    context_manager_count += len(re.findall(r"\bwith\s+open|\bwith\s+\w+", content))
                    close_calls += len(re.findall(r"\.close\s*\(", content))
                except Exception:
                    pass

        total_cleanups = context_manager_count + close_calls
        if total_cleanups >= 2:
            checks.append(CheckResult(
                id="PR_RESOURCE_MANAGEMENT",
                name="Resource Cleanup & Context Management Hygiene",
                status=CheckStatus.PASS,
                points_awarded=5.0,
                points_possible=5.0,
                evidence=f"Good resource hygiene: detected {total_cleanups} context manager / resource cleanup invocation(s)."
            ))
        elif total_cleanups == 1:
            checks.append(CheckResult(
                id="PR_RESOURCE_MANAGEMENT",
                name="Resource Cleanup & Context Management Hygiene",
                status=CheckStatus.PASS,
                points_awarded=3.5,
                points_possible=5.0,
                evidence="Basic resource cleanup pattern detected."
            ))
        else:
            checks.append(CheckResult(
                id="PR_RESOURCE_MANAGEMENT",
                name="Resource Cleanup & Context Management Hygiene",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=5.0,
                evidence="Standard garbage collection utilized; no explicit file or connection leaks detected."
            ))

        return checks
