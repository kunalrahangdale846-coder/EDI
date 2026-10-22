"""
DevCollab Pro - Main Evaluation Engine Orchestrator
Ties together language detection, all 7 criterion evaluators, and MCDA ranking.

Integration: This module is called from evaluation_queue.py after artifact extraction.
It replaces the C++ evaluator's scoring for the Python analysis path while reusing
the C++ tool's raw output as supplemental evidence for C/C++ projects.
"""

import hashlib
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List, Optional

from .rubric import RUBRIC_DEFINITIONS, RUBRIC_VERSION
from .models import EvaluationReport
from .adapters import get_adapter_for_project, get_all_applicable_adapters
from .evaluators import EVALUATOR_REGISTRY
from .ranking import calculate_wsm, calculate_topsis, calculate_weighted_borda
from .similarity import compute_tf_idf_similarity
from .ml_evaluator import ml_evaluator

logger = logging.getLogger("evaluation_engine")


def _compute_artifact_hash(project_root: Path) -> str:
    """Compute a deterministic SHA-256 content hash over all source files."""
    hasher = hashlib.sha256()
    source_exts = {".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".cpp", ".c", ".hpp", ".h"}
    files = sorted(
        f for f in project_root.rglob("*")
        if f.is_file() and f.suffix in source_exts
        and all(skip not in f.parts for skip in (".git", "node_modules", "dist", "build", "__pycache__"))
    )
    for f in files:
        try:
            hasher.update(f.read_bytes())
        except Exception:
            pass
    return hasher.hexdigest()


def _detect_tools(project_root: Path) -> Dict[str, str]:
    """Probe available analysis tools. Does not execute untrusted code."""
    import shutil, subprocess
    tools = {"devcollab-ast-engine": "2.0.0"}
    for tool_name, version_flag in [("ruff", "--version"), ("pylint", "--version")]:
        if shutil.which(tool_name):
            try:
                result = subprocess.run([tool_name, version_flag], capture_output=True, text=True, timeout=5)
                ver_line = (result.stdout or result.stderr or "").split("\n")[0]
                tools[tool_name] = ver_line.strip()
            except Exception:
                pass
    return tools


def _generate_deterministic_feedback(criteria_results: Dict[str, Any]) -> str:
    """
    Produce concise, evidence-based feedback from actual check results.
    This is purely rule-based — no LLM is invoked for scoring.
    """
    lines = []
    for crit_id, result in criteria_results.items():
        awarded = result.get("awarded_points", 0)
        max_pts = result.get("max_points", 1)
        pct = (awarded / max_pts * 100) if max_pts > 0 else 0
        failed = result.get("failed_checks", [])
        if pct >= 90:
            lines.append(f"✓ {result['name']}: Excellent ({awarded:.1f}/{max_pts:.0f} pts).")
        elif pct >= 60:
            lines.append(f"◑ {result['name']}: Satisfactory ({awarded:.1f}/{max_pts:.0f} pts)." +
                         (f" Improve: {failed[0]}" if failed else ""))
        else:
            lines.append(f"✗ {result['name']}: Needs improvement ({awarded:.1f}/{max_pts:.0f} pts)." +
                         (f" Missing: {', '.join(failed[:2])}" if failed else ""))
    return " | ".join(lines)


def run_python_evaluation_engine(
    project_root: Path,
    submission_id: str,
    repository_url: Optional[str] = None,
    commit_sha: Optional[str] = None,
    custom_weights: Optional[Dict[str, float]] = None
) -> Dict[str, Any]:
    """
    Main entry point for the Python evaluation engine.
    Returns a dict suitable for storage in workflow_evaluations.details_json.

    Scoring contract:
        criterion_contribution = criterion_weight * normalized_criterion_score
        total_score = sum of all criterion_contributions
    """
    engine_start = time.time()
    timestamp = datetime.now(timezone.utc).isoformat()

    # Verify we are evaluating the correct artifact — never fall back to dev working directory
    if not project_root.exists() or not project_root.is_dir():
        raise ValueError(
            f"Project root does not exist or is not a directory: {project_root}. "
            "Local fallback evaluation is prohibited."
        )

    # Language detection
    adapters = get_all_applicable_adapters(project_root)
    primary_adapter = adapters[0]
    logger.info(f"[{submission_id}] Detected primary language: {primary_adapter.name}")

    # Tool manifest
    tool_manifest = _detect_tools(project_root)

    # Content hash for artifact identity
    content_hash = _compute_artifact_hash(project_root)
    artifact_identity = {
        "submission_id": submission_id,
        "project_root": str(project_root),
        "content_sha256": content_hash,
        "repository_url": repository_url,
        "commit_sha": commit_sha,
        "evaluated_at": timestamp,
    }

    # Build the per-evaluator context
    context = {
        "adapter": primary_adapter,
        "tool_names": list(tool_manifest.keys()),
        "submission_id": submission_id,
    }

    # Run all 7 criterion evaluators
    rubric = RUBRIC_DEFINITIONS if not custom_weights else RUBRIC_DEFINITIONS
    criteria_results: Dict[str, Any] = {}
    total_score = 0.0
    limitations = []

    for crit_id, EvaluatorClass in EVALUATOR_REGISTRY.items():
        crit_def = rubric.get(crit_id, {})
        try:
            evaluator = EvaluatorClass()
            result = evaluator.evaluate(project_root, context)
            # Weighted score = normalized [0,1] * weight
            # Since max_points == weight, awarded_points already is the weighted score
            total_score += result.awarded_points
            criteria_results[crit_id] = result.to_dict()
            logger.info(
                f"[{submission_id}] {crit_id}: {result.awarded_points:.1f}/{result.max_points:.0f} pts "
                f"({result.execution_status.value})"
            )
        except Exception as e:
            logger.error(f"[{submission_id}] {crit_id} EVALUATOR ERROR: {e}", exc_info=True)
            limitations.append(f"{crit_id}: {str(e)[:120]}")
            criteria_results[crit_id] = {
                "criterion_id": crit_id,
                "name": crit_def.get("name", crit_id),
                "execution_status": "ERROR",
                "awarded_points": 0.0,
                "max_points": crit_def.get("max_points", 0.0),
                "error_details": str(e)
            }

    # ML predictor (disabled by default — see ml_evaluator.py)
    ml_status = ml_evaluator.get_status()

    # Generate deterministic, evidence-based feedback
    feedback = _generate_deterministic_feedback(criteria_results)

    engine_duration_ms = int((time.time() - engine_start) * 1000)

    # Backward-compatible keys for workflow_evaluations table
    func_result = criteria_results.get("functional_correctness", {})
    cq_result = criteria_results.get("code_quality_maintainability", {})

    func_awarded = func_result.get("awarded_points", 0.0)
    func_max = func_result.get("max_points", 35.0)
    cq_awarded = cq_result.get("awarded_points", 0.0)
    cq_max = cq_result.get("max_points", 10.0)

    func_raw = (func_awarded / func_max * 100.0) if func_max > 0 else 0.0
    cq_raw = (cq_awarded / cq_max * 100.0) if cq_max > 0 else 0.0

    full_report = {
        # Legacy schema compatibility keys
        "functionality_raw": round(func_raw, 2),
        "functionality_weighted": round(func_awarded, 2),
        "code_quality_raw": round(cq_raw, 2),
        "code_quality_weighted": round(cq_awarded, 2),
        "total_score": round(total_score, 2),
        "feedback": feedback,

        # Full engine report
        "engine_version": "python-evaluation-engine-2.0.0",
        "rubric_version": RUBRIC_VERSION,
        "detected_language": primary_adapter.name,
        "artifact_identity": artifact_identity,
        "timestamp": timestamp,
        "engine_duration_ms": engine_duration_ms,
        "total_possible": 100.0,
        "criteria": criteria_results,
        "ml_status": ml_status,
        "tool_manifest": tool_manifest,
        "unresolved_limitations": limitations,
    }

    return full_report


# ─────────────────────────────────────────────────────────────────────────────
# HACKATHON-LEVEL RANKING: aggregate per-team scores into MCDA rankings
# ─────────────────────────────────────────────────────────────────────────────

def rank_hackathon_submissions(
    submissions: List[Dict[str, Any]],
    custom_weights: Optional[Dict[str, float]] = None
) -> Dict[str, Any]:
    """
    Compute TOPSIS + WSM rankings over all evaluated submissions for a hackathon.
    Each submission must have 'id' and per-criterion normalized scores [0,1].
    Returns both WSM and TOPSIS rankings plus Kendall's Tau agreement.
    """
    from .ranking import calculate_topsis, calculate_wsm, calculate_kendalls_tau, run_sensitivity_analysis

    if not submissions:
        return {"wsm": [], "topsis": [], "tau": None, "sensitivity": None}

    weights = custom_weights or {k: v["weight"] for k, v in RUBRIC_DEFINITIONS.items()}
    criteria = list(RUBRIC_DEFINITIONS.keys())
    directions = {k: v["direction"] for k, v in RUBRIC_DEFINITIONS.items()}

    # Build decision matrix with normalized scores
    decision_matrix = []
    for sub in submissions:
        row = {"id": sub["id"]}
        details = sub.get("criteria", {})
        for crit in criteria:
            crit_data = details.get(crit, {})
            row[crit] = crit_data.get("normalized_score", 0.0)
        decision_matrix.append(row)

    wsm_results = calculate_wsm(decision_matrix, weights, id_key="id")
    topsis_results = calculate_topsis(decision_matrix, criteria, weights, directions, id_key="id")

    wsm_ranking = [x["id"] for x in wsm_results]
    topsis_ranking = [x["id"] for x in topsis_results]
    tau = calculate_kendalls_tau(wsm_ranking, topsis_ranking) if len(submissions) >= 2 else None

    sensitivity = None
    if len(submissions) >= 2 and len(decision_matrix) >= 2:
        try:
            sensitivity = run_sensitivity_analysis(decision_matrix, criteria, weights, directions)
        except Exception:
            pass

    return {
        "wsm": wsm_results,
        "topsis": topsis_results,
        "tau": tau,
        "sensitivity": sensitivity,
        "weights_used": weights,
        "rubric_version": RUBRIC_VERSION,
    }
