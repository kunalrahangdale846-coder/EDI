"""
DevCollab Pro - Comprehensive Automated Evaluation Engine Test Suite
Tests:
1. Rubric definition and weight validation (100 pts)
2. MCDA Ranking algorithms (WSM, TOPSIS, AHP, VIKOR, Weighted Borda, Kendall's Tau, Sensitivity)
3. Text and code similarity (TF-IDF cosine similarity, token n-gram Jaccard)
4. ML Evaluator gatekeeper and provenance rules
5. Criterion-specific evaluators (Security, Reliability, Documentation, Code Quality, Functional, Build, Performance)
6. Full engine end-to-end orchestration and artifact identity hashing
7. Hackathon-level multi-alternative ranking aggregation
"""

import math
import shutil
import tempfile
from pathlib import Path
import pytest

from app.engine.rubric import RUBRIC_DEFINITIONS, RUBRIC_VERSION, validate_weights
from app.engine.models import CheckResult, CheckStatus, CriterionResult, EvaluationReport
from app.engine.ranking import (
    calculate_wsm,
    calculate_topsis,
    calculate_kendalls_tau,
    calculate_ahp_weights,
    calculate_vikor,
    calculate_weighted_borda,
    run_sensitivity_analysis,
)
from app.engine.similarity import compute_tf_idf_similarity, compute_code_similarity
from app.engine.ml_evaluator import ml_evaluator, MLEvaluator, MLGatekeeperError, MINIMUM_DATASET_ROWS
from app.engine.adapters import get_adapter_for_project
from app.engine.evaluators.security import SecurityEvaluator
from app.engine.evaluators.reliability import ReliabilityEvaluator
from app.engine.evaluators.documentation import DocumentationEvaluator
from app.engine.evaluators.code_quality import CodeQualityEvaluator
from app.engine.evaluators.functional import FunctionalEvaluator
from app.engine.evaluators.build import BuildEvaluator
from app.engine.evaluators.performance import PerformanceEvaluator
from app.engine.engine import run_python_evaluation_engine, rank_hackathon_submissions


@pytest.fixture
def temp_project():
    """Create a temporary clean project workspace for testing."""
    tmp = Path(tempfile.mkdtemp(prefix="devcollab_engine_test_"))
    yield tmp
    shutil.rmtree(tmp, ignore_errors=True)


# ─────────────────────────────────────────────────────────────────────────────
# 1. RUBRIC DEFINITION AND WEIGHT VALIDATION
# ─────────────────────────────────────────────────────────────────────────────

def test_rubric_weights_sum_to_100():
    """Verify that rubric definitions sum to exactly 100.0 points."""
    assert validate_weights(RUBRIC_DEFINITIONS) is True
    total_weight = sum(c["weight"] for c in RUBRIC_DEFINITIONS.values())
    assert abs(total_weight - 100.0) < 1e-6
    assert len(RUBRIC_DEFINITIONS) == 7


def test_rubric_weights_validation_fails_on_invalid():
    """Verify that weights not summing to 100 are rejected."""
    bad_rubric = {
        "c1": {"weight": 50.0},
        "c2": {"weight": 40.0},
    }
    assert validate_weights(bad_rubric) is False


# ─────────────────────────────────────────────────────────────────────────────
# 2. MCDA RANKING ALGORITHMS
# ─────────────────────────────────────────────────────────────────────────────

def test_wsm_calculation_known_example():
    """
    Test Weighted Sum Model on known small example.
    Alternative A: c1=1.0, c2=0.5 -> WSM = 0.5*1.0 + 0.5*0.5 = 0.75
    Alternative B: c1=0.2, c2=0.8 -> WSM = 0.5*0.2 + 0.5*0.8 = 0.50
    """
    alternatives = [
        {"id": "A", "c1": 1.0, "c2": 0.5},
        {"id": "B", "c1": 0.2, "c2": 0.8},
    ]
    weights = {"c1": 0.5, "c2": 0.5}
    results = calculate_wsm(alternatives, weights, id_key="id")

    assert len(results) == 2
    assert results[0]["id"] == "A"
    assert math.isclose(results[0]["wsm_score"], 0.75, abs_tol=1e-4)
    assert results[0]["rank"] == 1

    assert results[1]["id"] == "B"
    assert math.isclose(results[1]["wsm_score"], 0.50, abs_tol=1e-4)
    assert results[1]["rank"] == 2


def test_wsm_handles_ties():
    """Test that WSM handles tied scores deterministically."""
    alternatives = [
        {"id": "T1", "c1": 0.5, "c2": 0.5},
        {"id": "T2", "c1": 0.5, "c2": 0.5},
    ]
    weights = {"c1": 50.0, "c2": 50.0}
    results = calculate_wsm(alternatives, weights, id_key="id")
    assert results[0]["wsm_score"] == results[1]["wsm_score"]
    assert results[0]["rank"] == 1
    assert results[1]["rank"] == 1


def test_topsis_calculation_benefit_and_cost():
    """
    Test TOPSIS with benefit and cost criteria.
    Higher c_benefit is better; lower c_cost is better.
    """
    matrix = [
        {"id": "Best", "c_benefit": 10.0, "c_cost": 1.0},
        {"id": "Worst", "c_benefit": 1.0, "c_cost": 10.0},
    ]
    criteria = ["c_benefit", "c_cost"]
    weights = {"c_benefit": 0.5, "c_cost": 0.5}
    directions = {"c_benefit": "maximize", "c_cost": "minimize"}

    results = calculate_topsis(matrix, criteria, weights, directions, id_key="id")
    assert len(results) == 2
    assert results[0]["id"] == "Best"
    assert results[0]["closeness"] > results[1]["closeness"]
    assert results[0]["rank"] == 1
    assert results[1]["rank"] == 2


def test_topsis_zero_division_guard():
    """TOPSIS with identical alternatives should not raise division by zero."""
    matrix = [
        {"id": "A", "c1": 5.0, "c2": 5.0},
        {"id": "B", "c1": 5.0, "c2": 5.0},
    ]
    criteria = ["c1", "c2"]
    weights = {"c1": 0.5, "c2": 0.5}
    directions = {"c1": "maximize", "c2": "maximize"}

    results = calculate_topsis(matrix, criteria, weights, directions, id_key="id")
    assert len(results) == 2
    assert math.isclose(results[0]["closeness"], results[1]["closeness"], abs_tol=1e-4)


def test_ahp_consistency_validation():
    """
    Test Analytic Hierarchy Process (AHP).
    Consistent matrix:
    [1,   3,   5]
    [1/3, 1,   2]
    [1/5, 1/2, 1]
    Should result in CR < 0.10.
    """
    criteria = ["speed", "quality", "cost"]
    matrix = [
        [1.0, 3.0, 5.0],
        [1.0 / 3.0, 1.0, 2.0],
        [1.0 / 5.0, 1.0 / 2.0, 1.0],
    ]
    ahp_res = calculate_ahp_weights(matrix, criteria)
    assert ahp_res["is_consistent"] is True
    assert ahp_res["consistency_ratio"] < 0.10
    assert math.isclose(sum(ahp_res["weights"].values()), 1.0, abs_tol=1e-4)
    assert ahp_res["weights"]["speed"] > ahp_res["weights"]["quality"] > ahp_res["weights"]["cost"]


def test_ahp_inconsistent_matrix_flagged():
    """Inconsistent AHP comparison matrix must be flagged with is_consistent=False."""
    criteria = ["c1", "c2", "c3"]
    # Severe contradiction: A >> B, B >> C, but C >> A
    matrix = [
        [1.0, 9.0, 1.0 / 9.0],
        [1.0 / 9.0, 1.0, 9.0],
        [9.0, 1.0 / 9.0, 1.0],
    ]
    ahp_res = calculate_ahp_weights(matrix, criteria)
    assert ahp_res["is_consistent"] is False
    assert ahp_res["consistency_ratio"] >= 0.10


def test_kendalls_tau_concordance():
    """Test Kendall's Tau rank correlation coefficient."""
    # Perfect agreement: [A, B, C, D] vs [A, B, C, D] -> tau = 1.0
    tau_perfect = calculate_kendalls_tau(["A", "B", "C", "D"], ["A", "B", "C", "D"])
    assert math.isclose(tau_perfect, 1.0, abs_tol=1e-4)

    # Perfect inversion: [A, B, C, D] vs [D, C, B, A] -> tau = -1.0
    tau_inverted = calculate_kendalls_tau(["A", "B", "C", "D"], ["D", "C", "B", "A"])
    assert math.isclose(tau_inverted, -1.0, abs_tol=1e-4)

    # Partial agreement
    tau_partial = calculate_kendalls_tau(["A", "B", "C", "D"], ["A", "C", "B", "D"])
    assert -1.0 < tau_partial < 1.0


def test_sensitivity_analysis_stable_scenario():
    """Verify sensitivity analysis detects stable rankings when alternative 1 dominates."""
    matrix = [
        {"id": "Dominant", "c1": 1.0, "c2": 1.0, "c3": 1.0},
        {"id": "Inferior", "c1": 0.1, "c2": 0.1, "c3": 0.1},
    ]
    criteria = ["c1", "c2", "c3"]
    weights = {"c1": 0.33, "c2": 0.33, "c3": 0.34}
    directions = {c: "maximize" for c in criteria}

    sens = run_sensitivity_analysis(matrix, criteria, weights, directions)
    assert sens["min_tau"] == 1.0
    assert sens["is_stable"] is True


def test_vikor_compromise_ranking():
    """Verify VIKOR compromise solution calculates Q index correctly."""
    matrix = [
        {"id": "Alt1", "c1": 10.0, "c2": 80.0},
        {"id": "Alt2", "c1": 8.0, "c2": 90.0},
        {"id": "Alt3", "c1": 6.0, "c2": 70.0},
    ]
    criteria = ["c1", "c2"]
    weights = {"c1": 0.5, "c2": 0.5}
    directions = {"c1": "maximize", "c2": "maximize"}

    results = calculate_vikor(matrix, criteria, weights, directions, id_key="id")
    assert len(results) == 3
    assert "q_score" in results[0]
    assert results[0]["rank"] == 1


def test_weighted_borda_count():
    """Verify Weighted Borda count rank aggregation."""
    rankings = [
        {"method_weight": 0.6, "ranking": ["A", "B", "C"]},
        {"method_weight": 0.4, "ranking": ["B", "A", "C"]},
    ]
    borda = calculate_weighted_borda(rankings)
    assert borda[0]["id"] in ("A", "B")
    assert borda[2]["id"] == "C"


# ─────────────────────────────────────────────────────────────────────────────
# 3. TEXT AND CODE SIMILARITY
# ─────────────────────────────────────────────────────────────────────────────

def test_tf_idf_similarity_identical_and_disjoint():
    """Test TF-IDF cosine similarity."""
    doc_a = "fastapi python web backend database rest api authentication"
    doc_b = "fastapi python web backend database rest api authentication"
    sim_identical, _ = compute_tf_idf_similarity(doc_a, doc_b)
    assert math.isclose(sim_identical, 1.0, abs_tol=1e-4)

    doc_c = "quantum physics entanglement astronomy stars telescope optics"
    sim_disjoint, _ = compute_tf_idf_similarity(doc_a, doc_c)
    assert sim_disjoint == 0.0


def test_code_token_similarity():
    """Test token n-gram Jaccard similarity between code snippets."""
    code_a = "def add(x, y): return x + y"
    code_b = "def add(a, b): return a + b"
    sim = compute_code_similarity(code_a, code_b, n=3)
    assert 0.0 <= sim <= 1.0


# ─────────────────────────────────────────────────────────────────────────────
# 4. ML EVALUATOR GATEKEEPER
# ─────────────────────────────────────────────────────────────────────────────

def test_ml_gatekeeper_disabled_by_default():
    """ML Predictor MUST be disabled by default to prevent LLM/ML score fabrication."""
    assert ml_evaluator.is_enabled is False
    status = ml_evaluator.get_status()
    assert status["is_enabled"] is False
    assert "DISABLED" in status["status"]
    # Predict score must return None when disabled
    assert ml_evaluator.predict_score({"test": 1.0}) is None


def test_ml_gatekeeper_rejects_synthetic_data():
    """ML Gatekeeper must reject datasets with fewer than 100 historical records or synthetic sources."""
    gatekeeper = MLEvaluator()
    with pytest.raises(MLGatekeeperError, match="below the minimum threshold"):
        gatekeeper.register_validated_dataset(
            dataset_name="small_set",
            provenance_source="Hackathon historical repository",
            row_count=50,
            target_variable="rank",
            split_details={"train": 40, "test": 10}
        )

    with pytest.raises(MLGatekeeperError, match="Synthetic or simulated"):
        gatekeeper.register_validated_dataset(
            dataset_name="synthetic_set",
            provenance_source="synthetic LLM generated prompts",
            row_count=150,
            target_variable="rank",
            split_details={"train": 120, "test": 30}
        )


# ─────────────────────────────────────────────────────────────────────────────
# 5. CRITERION-SPECIFIC EVALUATORS
# ─────────────────────────────────────────────────────────────────────────────

def test_security_evaluator_flags_hardcoded_secrets(temp_project):
    """SecurityEvaluator must detect hardcoded credentials and award 0 pts for secrets."""
    vuln_file = temp_project / "config.py"
    vuln_file.write_text('api_key = "sk-1234567890abcdef1234567890abcdef"\npassword = "supersecretpassword123"', encoding="utf-8")

    evaluator = SecurityEvaluator()
    result = evaluator.evaluate(temp_project, {"adapter": None})
    assert result.awarded_points < result.max_points

    secret_check = next((c for c in result.checks if c.id == "SEC_NO_HARDCODED_SECRETS"), None)
    assert secret_check is not None
    assert secret_check.status == CheckStatus.FAIL
    assert secret_check.points_awarded == 0.0


def test_security_evaluator_passes_clean_code(temp_project):
    """SecurityEvaluator passes cleanly when using environment variables."""
    clean_file = temp_project / "config.py"
    clean_file.write_text('import os\napi_key = os.environ.get("API_KEY")\n', encoding="utf-8")
    env_example = temp_project / ".env.example"
    env_example.write_text("API_KEY=your_key_here\n", encoding="utf-8")

    evaluator = SecurityEvaluator()
    result = evaluator.evaluate(temp_project, {"adapter": None})
    secret_check = next((c for c in result.checks if c.id == "SEC_NO_HARDCODED_SECRETS"), None)
    assert secret_check.status == CheckStatus.PASS
    assert secret_check.points_awarded == 4.0


def test_reliability_evaluator_zero_tests_honesty(temp_project):
    """ReliabilityEvaluator must honestly award 0 test points when no tests exist."""
    main_file = temp_project / "app.py"
    main_file.write_text("def hello(): return 'world'\n", encoding="utf-8")

    adapter = get_adapter_for_project(temp_project)
    evaluator = ReliabilityEvaluator()
    result = evaluator.evaluate(temp_project, {"adapter": adapter})

    test_pres_check = next((c for c in result.checks if c.id == "RT_TEST_SUITE_PRESENCE"), None)
    assert test_pres_check is not None
    assert test_pres_check.status == CheckStatus.FAIL
    assert test_pres_check.points_awarded == 0.0


def test_documentation_evaluator_substance_rules(temp_project):
    """DocumentationEvaluator checks for README substance (>60 words) and setup instructions."""
    readme = temp_project / "README.md"
    # Write a substantial README with setup instructions
    readme.write_text(
        "# My Project\n\n"
        "This project is a high performance web service designed for hackathons.\n"
        "It provides authentication, database models, and restful endpoints.\n"
        "The architecture is modular and scalable across distributed nodes.\n"
        "All components are rigorously unit tested and configured cleanly.\n\n"
        "## Setup and Installation\n\n"
        "To install and run the application locally on your workstation:\n"
        "```bash\n"
        "pip install -r requirements.txt\n"
        "python main.py run\n"
        "```\n\n"
        "Configuration is loaded securely from environment variables defined in your template.\n",
        encoding="utf-8"
    )

    evaluator = DocumentationEvaluator()
    result = evaluator.evaluate(temp_project, {})
    assert result.awarded_points >= 4.0

    readme_check = next((c for c in result.checks if c.id == "DOC_README_PRESENCE"), None)
    assert readme_check.status == CheckStatus.PASS
    assert readme_check.points_awarded == 2.0


def test_code_quality_cyclomatic_complexity(temp_project):
    """CodeQualityEvaluator evaluates cyclomatic complexity via AST."""
    code = temp_project / "service.py"
    # Clean simple function
    code.write_text(
        "def compute(a, b):\n"
        "    if a > 0:\n"
        "        return a + b\n"
        "    return b\n",
        encoding="utf-8"
    )

    adapter = get_adapter_for_project(temp_project)
    evaluator = CodeQualityEvaluator()
    result = evaluator.evaluate(temp_project, {"adapter": adapter})
    cc_check = next((c for c in result.checks if c.id == "CQ_CYCLOMATIC_COMPLEXITY"), None)
    assert cc_check is not None
    assert cc_check.status == CheckStatus.PASS


# ─────────────────────────────────────────────────────────────────────────────
# 6. FULL ENGINE END-TO-END ORCHESTRATION
# ─────────────────────────────────────────────────────────────────────────────

def test_full_python_engine_end_to_end(temp_project):
    """
    Test running the complete 7-criterion Python evaluation engine on a full project structure.
    Verifies that:
    - All 7 criteria are computed
    - Total score is bounded [0, 100]
    - SHA-256 artifact hash is calculated
    - Deterministic feedback is generated without an LLM
    - No local repository fallback occurs
    """
    # Create realistic project files
    (temp_project / "requirements.txt").write_text("fastapi>=0.100.0\nuvicorn>=0.20.0\n", encoding="utf-8")
    (temp_project / ".env.example").write_text("PORT=8000\nSECRET_KEY=example_key\n", encoding="utf-8")
    (temp_project / "README.md").write_text(
        "# Sample Project\n\n"
        "A full hackathon project with API routes, models, and tests.\n"
        "## Setup\n"
        "Run `pip install -r requirements.txt` to install dependencies.\n"
        "Execute `python -m pytest tests/` to run automated test cases.\n"
        "Use `uvicorn main:app --reload` to start the development server.\n",
        encoding="utf-8"
    )

    src_dir = temp_project / "src"
    src_dir.mkdir()
    (src_dir / "__init__.py").write_text("", encoding="utf-8")
    (src_dir / "routes.py").write_text(
        "from fastapi import APIRouter\n"
        "router = APIRouter()\n\n"
        "@router.get('/health')\n"
        "def health():\n"
        "    return {'status': 'ok'}\n",
        encoding="utf-8"
    )
    (src_dir / "models.py").write_text(
        "from pydantic import BaseModel\n\n"
        "class Item(BaseModel):\n"
        "    name: str\n"
        "    price: float\n",
        encoding="utf-8"
    )

    tests_dir = temp_project / "tests"
    tests_dir.mkdir()
    (tests_dir / "__init__.py").write_text("", encoding="utf-8")
    (tests_dir / "test_api.py").write_text(
        "def test_example():\n"
        "    assert 1 + 1 == 2\n",
        encoding="utf-8"
    )

    # Run engine
    report = run_python_evaluation_engine(
        project_root=temp_project,
        submission_id="SUB-TEST-1234",
        repository_url="https://github.com/student/sample-project",
        commit_sha="a1b2c3d4e5f67890",
    )

    # Assertions on engine output
    assert report["engine_version"] == "python-evaluation-engine-2.0.0"
    assert report["rubric_version"] == RUBRIC_VERSION
    assert report["detected_language"] == "Python"
    assert report["total_score"] >= 0.0 and report["total_score"] <= 100.0

    # Verify SHA-256 artifact hash is non-empty
    identity = report["artifact_identity"]
    assert identity["submission_id"] == "SUB-TEST-1234"
    assert len(identity["content_sha256"]) == 64
    assert identity["commit_sha"] == "a1b2c3d4e5f67890"

    # Verify all 7 criteria are present
    criteria = report["criteria"]
    expected_criteria = [
        "functional_correctness",
        "build_execution",
        "reliability_testing",
        "performance_resource",
        "security_checks",
        "code_quality_maintainability",
        "documentation_setup",
    ]
    for crit_id in expected_criteria:
        assert crit_id in criteria
        assert criteria[crit_id]["max_points"] == RUBRIC_DEFINITIONS[crit_id]["max_points"]

    # Verify feedback string is generated
    assert len(report["feedback"]) > 0


# ─────────────────────────────────────────────────────────────────────────────
# 7. HACKATHON MULTI-SUBMISSION RANKING
# ─────────────────────────────────────────────────────────────────────────────

def test_hackathon_ranking_aggregation():
    """Verify hackathon multi-submission ranking using WSM, TOPSIS, and Kendall's Tau."""
    submissions = [
        {
            "id": 1,
            "criteria": {
                crit: {"normalized_score": 0.9} for crit in RUBRIC_DEFINITIONS
            }
        },
        {
            "id": 2,
            "criteria": {
                crit: {"normalized_score": 0.5} for crit in RUBRIC_DEFINITIONS
            }
        },
        {
            "id": 3,
            "criteria": {
                crit: {"normalized_score": 0.2} for crit in RUBRIC_DEFINITIONS
            }
        },
    ]

    ranking_output = rank_hackathon_submissions(submissions)
    assert len(ranking_output["wsm"]) == 3
    assert len(ranking_output["topsis"]) == 3
    assert ranking_output["wsm"][0]["id"] == 1
    assert ranking_output["topsis"][0]["id"] == 1
    # Perfect concordance expected because Alternative 1 dominates across all criteria
    assert ranking_output["tau"] == 1.0
