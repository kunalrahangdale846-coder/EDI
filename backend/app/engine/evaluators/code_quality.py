"""
DevCollab Pro - Code Quality & Maintainability Evaluator (10 points)
ISO/IEC 25010:2023 Maintainability (Modularity, Reusability, Analysability, Modifiability)
"""

import re
from collections import Counter
from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus

# Thresholds per ISO/IEC 25010 and SEI SEI CMMI practical guides
COMPLEXITY_AVG_THRESHOLD = 10   # Flag if average cyclomatic complexity > 10
COMPLEXITY_MAX_THRESHOLD = 25   # Flag if any single function > 25
DUPLICATION_THRESHOLD = 0.10    # Flag if token-level duplication > 10%


def _compute_token_duplication(project_root: Path) -> float:
    """
    Estimate token duplication ratio using 6-token n-gram Jaccard overlap.
    Compares every pair of source files; returns an aggregate estimate [0.0, 1.0].
    Capped at 20 files to keep runtime bounded.
    """
    source_files = [
        f for f in project_root.rglob("*")
        if f.is_file()
        and f.suffix in (".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".cpp", ".c")
        and all(skip not in f.parts for skip in (".git", "node_modules", "dist", "build", "__pycache__", "test"))
    ][:20]

    if len(source_files) < 2:
        return 0.0

    def tokenize(content: str) -> List[str]:
        content = re.sub(r"#.*|//.*", "", content)
        content = re.sub(r'""".*?"""|\'\'\'.*?\'\'\'', "", content, flags=re.DOTALL)
        content = re.sub(r'"[^"]*"|\'[^\']*\'', "STR", content)
        return re.findall(r"[a-zA-Z_]\w*|[0-9]+|[=+\-*/;{}()\[\]<>!&|]", content)

    ngram_sets = []
    for f in source_files:
        try:
            tokens = tokenize(f.read_text(encoding="utf-8", errors="replace"))
            n = 6
            if len(tokens) >= n:
                ngrams = set(tuple(tokens[i:i+n]) for i in range(len(tokens) - n + 1))
                ngram_sets.append(ngrams)
        except Exception:
            pass

    if len(ngram_sets) < 2:
        return 0.0

    total_union = 0
    total_intersection = 0
    pairs = 0
    for i in range(len(ngram_sets)):
        for j in range(i + 1, len(ngram_sets)):
            u = len(ngram_sets[i] | ngram_sets[j])
            it = len(ngram_sets[i] & ngram_sets[j])
            if u > 0:
                total_union += u
                total_intersection += it
                pairs += 1

    return total_intersection / total_union if total_union > 0 else 0.0


class CodeQualityEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("code_quality_maintainability")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        adapter = context.get("adapter")
        checks = []

        # 1. Cyclomatic Complexity (4 pts)
        syntax = adapter.analyze_syntax(project_root) if adapter else {}
        cyclomatic = syntax.get("cyclomatic", {})
        avg_cc = cyclomatic.get("average", 1.0)
        max_cc = cyclomatic.get("max", 1)
        files_parsed = syntax.get("files_parsed", 0)

        if files_parsed == 0:
            checks.append(CheckResult(
                id="CQ_CYCLOMATIC_COMPLEXITY",
                name="Cyclomatic Complexity Control (Avg < 10, Max < 25)",
                status=CheckStatus.UNAVAILABLE,
                points_awarded=2.0,
                points_possible=4.0,
                evidence="Cyclomatic complexity cannot be measured for this language/runtime from static AST."
            ))
        elif avg_cc <= COMPLEXITY_AVG_THRESHOLD and max_cc <= COMPLEXITY_MAX_THRESHOLD:
            checks.append(CheckResult(
                id="CQ_CYCLOMATIC_COMPLEXITY",
                name="Cyclomatic Complexity Control (Avg < 10, Max < 25)",
                status=CheckStatus.PASS,
                points_awarded=4.0,
                points_possible=4.0,
                evidence=f"Well-controlled complexity: avg={avg_cc:.1f} (threshold ≤ {COMPLEXITY_AVG_THRESHOLD}), max={max_cc} (threshold ≤ {COMPLEXITY_MAX_THRESHOLD}).",
                metric_value={"average": avg_cc, "max": max_cc}
            ))
        elif avg_cc <= 15 and max_cc <= 35:
            checks.append(CheckResult(
                id="CQ_CYCLOMATIC_COMPLEXITY",
                name="Cyclomatic Complexity Control (Avg < 10, Max < 25)",
                status=CheckStatus.PASS,
                points_awarded=2.5,
                points_possible=4.0,
                evidence=f"Moderate complexity: avg={avg_cc:.1f}, max={max_cc}. Some functions exceed recommended thresholds.",
                metric_value={"average": avg_cc, "max": max_cc}
            ))
        else:
            checks.append(CheckResult(
                id="CQ_CYCLOMATIC_COMPLEXITY",
                name="Cyclomatic Complexity Control (Avg < 10, Max < 25)",
                status=CheckStatus.FAIL,
                points_awarded=0.5,
                points_possible=4.0,
                evidence=f"High complexity: avg={avg_cc:.1f} > {COMPLEXITY_AVG_THRESHOLD} or max={max_cc} > {COMPLEXITY_MAX_THRESHOLD}. Risk of poor maintainability.",
                metric_value={"average": avg_cc, "max": max_cc}
            ))

        # 2. Code Duplication Analysis (3 pts)
        dup_ratio = _compute_token_duplication(project_root)
        dup_pct = dup_ratio * 100.0

        if dup_ratio < DUPLICATION_THRESHOLD:
            checks.append(CheckResult(
                id="CQ_DUPLICATION_ANALYSIS",
                name="Code Duplication Prevention (< 10% duplication)",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=3.0,
                evidence=f"Low duplication ratio: {dup_pct:.1f}% (threshold < {DUPLICATION_THRESHOLD*100:.0f}%). Good DRY principle adherence.",
                metric_value={"duplication_percent": round(dup_pct, 2)}
            ))
        elif dup_ratio < 0.20:
            checks.append(CheckResult(
                id="CQ_DUPLICATION_ANALYSIS",
                name="Code Duplication Prevention (< 10% duplication)",
                status=CheckStatus.PASS,
                points_awarded=1.5,
                points_possible=3.0,
                evidence=f"Moderate duplication: {dup_pct:.1f}%. Consider refactoring duplicated logic into shared modules.",
                metric_value={"duplication_percent": round(dup_pct, 2)}
            ))
        else:
            checks.append(CheckResult(
                id="CQ_DUPLICATION_ANALYSIS",
                name="Code Duplication Prevention (< 10% duplication)",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=3.0,
                evidence=f"High duplication: {dup_pct:.1f}%. Significant code redundancy detected (threshold < 10%).",
                metric_value={"duplication_percent": round(dup_pct, 2)}
            ))

        # 3. Modularity & Package Organization (3 pts)
        src_files = [
            f for f in project_root.rglob("*")
            if f.is_file()
            and f.suffix in (".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".cpp", ".c")
            and all(skip not in f.parts for skip in (".git", "node_modules", "dist", "build", "__pycache__"))
        ]
        directories = set(f.parent for f in src_files if f.parent != project_root)
        file_count = len(src_files)
        dir_count = len(directories)

        if dir_count >= 2 and file_count >= 4:
            checks.append(CheckResult(
                id="CQ_MODULARITY",
                name="Architectural Modularity & Package Organization",
                status=CheckStatus.PASS,
                points_awarded=3.0,
                points_possible=3.0,
                evidence=f"Good modularity: {file_count} source files across {dir_count} distinct package/module directories."
            ))
        elif dir_count >= 1 and file_count >= 2:
            checks.append(CheckResult(
                id="CQ_MODULARITY",
                name="Architectural Modularity & Package Organization",
                status=CheckStatus.PASS,
                points_awarded=2.0,
                points_possible=3.0,
                evidence=f"Basic separation: {file_count} source files in {dir_count} subdirectory/ies."
            ))
        else:
            checks.append(CheckResult(
                id="CQ_MODULARITY",
                name="Architectural Modularity & Package Organization",
                status=CheckStatus.FAIL,
                points_awarded=0.5,
                points_possible=3.0,
                evidence=f"Monolithic structure: {file_count} source file(s) in a flat layout with no module separation."
            ))

        return checks
