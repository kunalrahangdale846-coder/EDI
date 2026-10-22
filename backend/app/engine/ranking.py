"""
DevCollab Pro - Multi-Criteria Decision Analysis & Statistical Ranking Engine
Implements mathematically rigorous algorithms:
- Weighted Sum Model (WSM) - Transparent baseline scoring
- TOPSIS (Technique for Order of Preference by Similarity to Ideal Solution)
- Kendall's Tau (Rank correlation and discordance analysis)
- Sensitivity Analysis (Rank stability under weight perturbations)
- Analytic Hierarchy Process (AHP) with Pairwise Consistency Ratio (CR < 0.10)
- VIKOR (VlseKriterijumska Optimizacija I Kompromisno Resenje)
- Weighted Borda Aggregation
"""

import math
from typing import Dict, Any, List, Tuple, Optional


# Saaty Random Consistency Index (RI) table for matrix sizes 1 through 10
SAATY_RI = {
    1: 0.00,
    2: 0.00,
    3: 0.58,
    4: 0.90,
    5: 1.12,
    6: 1.24,
    7: 1.32,
    8: 1.41,
    9: 1.45,
    10: 1.49,
}


# ─────────────────────────────────────────────────────────────────────────────
# 1. WEIGHTED SUM MODEL (WSM)
# ─────────────────────────────────────────────────────────────────────────────

def calculate_wsm(
    alternatives: List[Dict[str, Any]],
    weights: Dict[str, float],
    id_key: str = "id"
) -> List[Dict[str, Any]]:
    """
    Calculate Weighted Sum Model (WSM) scores for alternatives:
        Score_i = sum(w_j * score_ij) / sum(w_j)
    Returns list of alternatives sorted by rank (1-indexed) in descending order of score.
    """
    if not alternatives:
        return []

    weight_sum = sum(weights.values())
    if weight_sum <= 0:
        raise ValueError("Sum of weights must be strictly positive.")

    scored = []
    for alt in alternatives:
        total = 0.0
        details = {}
        for crit, w in weights.items():
            val = float(alt.get(crit, 0.0))
            contribution = (w / weight_sum) * val
            total += contribution
            details[crit] = contribution

        scored.append({
            "id": alt.get(id_key),
            "score": total,
            "wsm_score": total,
            "details": details,
            "raw": alt
        })

    # Sort descending by score, tie-break deterministically by ID string
    scored.sort(key=lambda x: (-x["score"], str(x["id"])))

    for idx, item in enumerate(scored):
        if idx > 0 and math.isclose(item["score"], scored[idx - 1]["score"], abs_tol=1e-6):
            item["rank"] = scored[idx - 1]["rank"]
        else:
            item["rank"] = idx + 1

    return scored


# ─────────────────────────────────────────────────────────────────────────────
# 2. TOPSIS (Technique for Order Preference by Similarity to Ideal Solution)
# ─────────────────────────────────────────────────────────────────────────────

def calculate_topsis(
    decision_matrix: List[Dict[str, Any]],
    criteria: List[str],
    weights: Dict[str, float],
    directions: Dict[str, str],  # "benefit" or "cost"
    id_key: str = "id"
) -> List[Dict[str, Any]]:
    """
    Multi-criteria ranking via TOPSIS:
    1. Vector Normalization: r_ij = x_ij / sqrt(sum(x_kj^2))
    2. Weighted Normalization: v_ij = w_j * r_ij
    3. Positive (PIS) & Negative (NIS) Ideal Solutions
    4. Euclidean Separation Distances (D+ and D-)
    5. Relative Closeness: C_i = D- / (D+ + D-)
    """
    m = len(decision_matrix)
    if m == 0:
        return []
    if m == 1:
        return [{
            "id": decision_matrix[0].get(id_key),
            "closeness": 1.0,
            "rank": 1,
            "d_plus": 0.0,
            "d_minus": 1.0,
            "raw": decision_matrix[0]
        }]

    # Normalize weights to sum to 1.0
    total_w = sum(weights[c] for c in criteria)
    if total_w <= 0:
        raise ValueError("Sum of criteria weights must be > 0")
    norm_w = {c: weights[c] / total_w for c in criteria}

    # Step 1: Vector Normalization denominators sqrt(sum(x_ij^2))
    denominators = {}
    for c in criteria:
        sum_sq = sum(float(row.get(c, 0.0)) ** 2 for row in decision_matrix)
        denominators[c] = math.sqrt(sum_sq) if sum_sq > 0 else 1.0

    # Step 2: Weighted Normalized Matrix
    weighted_matrix = []
    for row in decision_matrix:
        w_row = {}
        for c in criteria:
            r_ij = float(row.get(c, 0.0)) / denominators[c]
            w_row[c] = r_ij * norm_w[c]
        weighted_matrix.append(w_row)

    # Step 3: Determine PIS (A+) and NIS (A-)
    pis = {}
    nis = {}
    for c in criteria:
        col_vals = [w_row[c] for w_row in weighted_matrix]
        direction = directions.get(c, "benefit").lower()
        if direction in ("benefit", "maximize", "max"):
            pis[c] = max(col_vals)
            nis[c] = min(col_vals)
        elif direction in ("cost", "minimize", "min"):
            pis[c] = min(col_vals)
            nis[c] = max(col_vals)
        else:
            raise ValueError(f"Unknown direction '{direction}' for criterion {c}. Expected 'benefit'/'maximize' or 'cost'/'minimize'.")

    # Step 4 & 5: Euclidean Distances and Closeness Coefficient
    results = []
    for idx, row in enumerate(decision_matrix):
        w_row = weighted_matrix[idx]
        d_plus = math.sqrt(sum((w_row[c] - pis[c]) ** 2 for c in criteria))
        d_minus = math.sqrt(sum((w_row[c] - nis[c]) ** 2 for c in criteria))

        denom = d_plus + d_minus
        closeness = d_minus / denom if denom > 0 else 0.5

        results.append({
            "id": row.get(id_key),
            "closeness": closeness,
            "d_plus": d_plus,
            "d_minus": d_minus,
            "raw": row
        })

    # Sort descending by closeness, tie-break deterministically by ID
    results.sort(key=lambda x: (-x["closeness"], str(x["id"])))

    for rank, item in enumerate(results, 1):
        item["rank"] = rank

    return results


# ─────────────────────────────────────────────────────────────────────────────
# 3. KENDALL'S TAU RANK CORRELATION
# ─────────────────────────────────────────────────────────────────────────────

def calculate_kendalls_tau(
    ranking_a: List[Any],
    ranking_b: List[Any]
) -> float:
    """
    Calculate Kendall's Tau-b rank correlation between two rankings of the same items.
    Range: [-1.0, 1.0]. Returns 1.0 for perfect agreement, -1.0 for exact inversion.
    """
    if len(ranking_a) != len(ranking_b):
        raise ValueError("Rankings must have identical length")
    n = len(ranking_a)
    if n < 2:
        return 1.0

    # Build index position maps
    pos_a = {item: i for i, item in enumerate(ranking_a)}
    pos_b = {item: i for i, item in enumerate(ranking_b)}

    concordant = 0
    discordant = 0
    ties_a = 0
    ties_b = 0

    items = list(pos_a.keys())
    for i in range(n):
        for j in range(i + 1, n):
            u, v = items[i], items[j]
            diff_a = pos_a[u] - pos_a[v]
            diff_b = pos_b[u] - pos_b[v]

            if diff_a == 0 and diff_b == 0:
                continue
            elif diff_a == 0:
                ties_a += 1
            elif diff_b == 0:
                ties_b += 1
            elif (diff_a > 0 and diff_b > 0) or (diff_a < 0 and diff_b < 0):
                concordant += 1
            else:
                discordant += 1

    denom = math.sqrt((concordant + discordant + ties_a) * (concordant + discordant + ties_b))
    if denom == 0:
        return 0.0

    return (concordant - discordant) / denom


# ─────────────────────────────────────────────────────────────────────────────
# 4. SENSITIVITY ANALYSIS
# ─────────────────────────────────────────────────────────────────────────────

def run_sensitivity_analysis(
    decision_matrix: List[Dict[str, Any]],
    criteria: List[str],
    base_weights: Dict[str, float],
    directions: Dict[str, str],
    perturbations: List[float] = None,
    id_key: str = "id"
) -> Dict[str, Any]:
    """
    Test rank stability by perturbing each criterion's weight (e.g. -20%, -10%, +10%, +20%)
    and re-normalizing the remaining weights proportionally.
    Measures Kendall's Tau between the baseline TOPSIS ranking and the perturbed rankings.
    """
    if perturbations is None:
        perturbations = [-0.20, -0.10, 0.10, 0.20]

    # Baseline ranking
    base_topsis = calculate_topsis(decision_matrix, criteria, base_weights, directions, id_key=id_key)
    base_ranking = [x["id"] for x in base_topsis]

    stability_report = {
        "baseline_ranking": base_ranking,
        "criteria_sensitivity": {},
        "is_stable": True
    }

    total_w = sum(base_weights[c] for c in criteria)
    norm_base = {c: base_weights[c] / total_w for c in criteria}

    min_overall_tau = 1.0

    for crit in criteria:
        crit_results = []
        for delta in perturbations:
            perturbed_w = norm_base.copy()
            target_val = perturbed_w[crit] * (1.0 + delta)
            target_val = max(0.01, min(0.95, target_val))  # Bound

            remainder = 1.0 - target_val
            current_other_sum = sum(norm_base[c] for c in criteria if c != crit)
            if current_other_sum > 0:
                for c in criteria:
                    if c != crit:
                        perturbed_w[c] = (norm_base[c] / current_other_sum) * remainder
            perturbed_w[crit] = target_val

            # Run TOPSIS with perturbed weights
            res = calculate_topsis(decision_matrix, criteria, perturbed_w, directions, id_key=id_key)
            new_ranking = [x["id"] for x in res]

            tau = calculate_kendalls_tau(base_ranking, new_ranking)
            min_overall_tau = min(min_overall_tau, tau)

            crit_results.append({
                "delta": delta,
                "tau": round(tau, 4),
                "rank_changed": base_ranking != new_ranking
            })

        stability_report["criteria_sensitivity"][crit] = crit_results

    # If Kendall's Tau drops below 0.70 under reasonable perturbations, ranking is flagged sensitive
    stability_report["min_tau"] = round(min_overall_tau, 4)
    stability_report["is_stable"] = min_overall_tau >= 0.70

    return stability_report


# ─────────────────────────────────────────────────────────────────────────────
# 5. ANALYTIC HIERARCHY PROCESS (AHP) WITH CONSISTENCY CHECK
# ─────────────────────────────────────────────────────────────────────────────

def calculate_ahp_weights(
    matrix: List[List[float]],
    criterion_names: List[str]
) -> Dict[str, Any]:
    """
    Derives criterion weights from an n x n pairwise comparison matrix.
    Computes priority weights via geometric mean, maximum eigenvalue lambda_max,
    Consistency Index (CI), and Consistency Ratio (CR = CI / RI).
    Rejects or flags inconsistencies if CR >= 0.10.
    """
    n = len(matrix)
    if n != len(criterion_names):
        raise ValueError("Matrix dimension must match number of criterion names")
    if n < 1:
        return {"weights": {}, "cr": 0.0, "is_consistent": True}
    if n == 1:
        return {"weights": {criterion_names[0]: 1.0}, "cr": 0.0, "is_consistent": True}

    # Step 1: Geometric mean of each row
    geom_means = []
    for row in matrix:
        product = 1.0
        for val in row:
            if val <= 0:
                raise ValueError("Pairwise comparison values must be strictly positive")
            product *= val
        geom_means.append(product ** (1.0 / n))

    # Step 2: Normalize to obtain priority vector
    total_gm = sum(geom_means)
    weights = [gm / total_gm for gm in geom_means]

    # Step 3: Compute lambda_max
    # Matrix-vector multiplication A * w
    aw = []
    for i in range(n):
        aw.append(sum(matrix[i][j] * weights[j] for j in range(n)))

    lambda_max = sum(aw[i] / weights[i] for i in range(n)) / n

    # Step 4: Consistency Index and Ratio
    ci = (lambda_max - n) / (n - 1)
    ri = SAATY_RI.get(n, 1.49)
    cr = ci / ri if ri > 0 else 0.0

    return {
        "weights": {name: round(w, 4) for name, w in zip(criterion_names, weights)},
        "lambda_max": round(lambda_max, 4),
        "ci": round(ci, 4),
        "cr": round(cr, 4),
        "consistency_ratio": round(cr, 4),
        "is_consistent": cr < 0.10,
        "warning": None if cr < 0.10 else f"Consistency ratio {cr:.3f} >= 0.10; pairwise judgments lack consistency."
    }


# ─────────────────────────────────────────────────────────────────────────────
# 6. VIKOR COMPROMISE RANKING
# ─────────────────────────────────────────────────────────────────────────────

def calculate_vikor(
    decision_matrix: List[Dict[str, Any]],
    criteria: List[str],
    weights: Dict[str, float],
    directions: Dict[str, str],
    v: float = 0.5,  # Weight of strategy of the "majority of criteria"
    id_key: str = "id"
) -> List[Dict[str, Any]]:
    """
    VIKOR method for multi-criteria optimization of complex systems.
    Computes S_i (utility measure), R_i (regret measure), and Q_i (compromise index).
    """
    m = len(decision_matrix)
    if m <= 1:
        return [{"id": decision_matrix[0].get(id_key) if m == 1 else None, "q": 0.0, "rank": 1}]

    total_w = sum(weights[c] for c in criteria)
    norm_w = {c: weights[c] / total_w for c in criteria}

    # Best f_j* and worst f_j^- for each criterion
    f_star = {}
    f_minus = {}
    for c in criteria:
        vals = [float(row.get(c, 0.0)) for row in decision_matrix]
        direction = directions.get(c, "benefit").lower()
        if direction == "benefit":
            f_star[c] = max(vals)
            f_minus[c] = min(vals)
        else:
            f_star[c] = min(vals)
            f_minus[c] = max(vals)

    s_list = []
    r_list = []
    for row in decision_matrix:
        s_i = 0.0
        r_terms = []
        for c in criteria:
            denom = f_star[c] - f_minus[c]
            denom = denom if denom != 0 else 1.0
            diff = abs(f_star[c] - float(row.get(c, 0.0)))
            term = norm_w[c] * (diff / denom)
            s_i += term
            r_terms.append(term)
        s_list.append(s_i)
        r_list.append(max(r_terms) if r_terms else 0.0)

    s_star = min(s_list)
    s_minus = max(s_list)
    r_star = min(r_list)
    r_minus = max(r_list)

    s_denom = s_minus - s_star if s_minus != s_star else 1.0
    r_denom = r_minus - r_star if r_minus != r_star else 1.0

    results = []
    for idx, row in enumerate(decision_matrix):
        s_i = s_list[idx]
        r_i = r_list[idx]
        q_i = v * ((s_i - s_star) / s_denom) + (1.0 - v) * ((r_i - r_star) / r_denom)
        results.append({
            "id": row.get(id_key),
            "s": s_i,
            "r": r_i,
            "q": q_i,
            "q_score": q_i,
            "raw": row
        })

    # Sort ascending by Q_i (lower Q is better)
    results.sort(key=lambda x: (x["q"], str(x["id"])))
    for rank, item in enumerate(results, 1):
        item["rank"] = rank

    return results


# ─────────────────────────────────────────────────────────────────────────────
# 7. WEIGHTED BORDA AGGREGATION
# ─────────────────────────────────────────────────────────────────────────────

def calculate_weighted_borda(
    rankings: List[Any]
) -> List[Dict[str, Any]]:
    """
    Weighted Borda Count aggregation across multiple valid ranking lists.
    For each ranking, position 1 gets (n - 1) points, position 2 gets (n - 2), etc.,
    multiplied by the voter_weight.
    Supports list of (ranking_list, voter_weight) tuples or list of dicts.
    """
    if not rankings:
        return []

    scores: Dict[Any, float] = {}
    for entry in rankings:
        if isinstance(entry, (tuple, list)):
            rank_list, weight = entry[0], float(entry[1])
        elif isinstance(entry, dict):
            rank_list = entry.get("ranking") or entry.get("rank_list", [])
            weight = float(entry.get("method_weight", entry.get("weight", 1.0)))
        else:
            continue

        n = len(rank_list)
        for idx, item in enumerate(rank_list):
            points = (n - 1 - idx) * weight
            scores[item] = scores.get(item, 0.0) + points

    sorted_items = sorted(scores.items(), key=lambda x: (-x[1], str(x[0])))
    return [
        {"id": item, "borda_points": pts, "rank": idx + 1}
        for idx, (item, pts) in enumerate(sorted_items)
    ]
