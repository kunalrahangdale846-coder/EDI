"""
DevCollab Pro - Similarity & Relevance Analysis Engine
Implements:
1. TF-IDF & Cosine Similarity for project textual descriptions and problem statement requirements.
2. Code-aware token similarity (token n-grams) for duplicate detection.
Note: Similarity is a signal for reviewer inspection, NOT definitive proof of plagiarism or lack of novelty.
"""

import math
import re
from collections import Counter
from typing import Dict, Any, List, Set, Tuple


STOP_WORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
    "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but",
    "by", "can", "did", "do", "does", "doing", "don", "down", "during", "each", "few", "for",
    "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself",
    "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just",
    "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once",
    "only", "or", "other", "our", "ours", "ourselves", "out", "over", "own", "s", "same", "she",
    "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them", "themselves",
    "then", "there", "these", "they", "this", "those", "through", "to", "too", "under", "until",
    "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom",
    "why", "with", "you", "your", "yours", "yourself", "yourselves"
}


def tokenize_text(text: str) -> List[str]:
    """Tokenize natural language text into lowercase words, filtering out short tokens and stop words."""
    if not text:
        return []
    words = re.findall(r"\b[a-zA-Z]{2,}\b", text.lower())
    return [w for w in words if w not in STOP_WORDS]


def compute_tf_idf_similarity(text_a: str, text_b: str) -> Tuple[float, List[str]]:
    """
    Computes TF-IDF Cosine Similarity between two text documents.
    Returns (similarity_score_between_0_and_1, top_shared_terms).
    """
    tokens_a = tokenize_text(text_a)
    tokens_b = tokenize_text(text_b)

    if not tokens_a or not tokens_b:
        return 0.0, []

    vocab = sorted(list(set(tokens_a + tokens_b)))
    doc_count = 2

    # Term Frequencies
    tf_a = Counter(tokens_a)
    tf_b = Counter(tokens_b)

    len_a = len(tokens_a)
    len_b = len(tokens_b)

    # Document Frequencies
    df = {}
    for term in vocab:
        count = (1 if term in tf_a else 0) + (1 if term in tf_b else 0)
        df[term] = count

    # Compute TF-IDF vectors
    vec_a = []
    vec_b = []
    for term in vocab:
        # Standard Smooth IDF: log(1 + (N / df))
        idf = math.log(1.0 + (doc_count / df[term]))
        vec_a.append((tf_a[term] / len_a) * idf)
        vec_b.append((tf_b[term] / len_b) * idf)

    # Cosine Similarity
    dot_product = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))

    if norm_a == 0 or norm_b == 0:
        return 0.0, []

    cosine_sim = dot_product / (norm_a * norm_b)
    shared_terms = sorted([t for t in set(tokens_a).intersection(set(tokens_b))], key=lambda t: -(tf_a[t] + tf_b[t]))

    return min(1.0, max(0.0, cosine_sim)), shared_terms[:10]


def tokenize_code(code: str) -> List[str]:
    """Tokenize source code by stripping comments and string literals, preserving syntax tokens."""
    # Strip line comments
    code = re.sub(r"//.*|#.*", "", code)
    # Strip block comments
    code = re.sub(r"/\*[\s\S]*?\*/|\"\"\"[\s\S]*?\"\"\"|'''[\s\S]*?'''", "", code)
    # Strip literal strings
    code = re.sub(r"\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*'", "STR_LITERAL", code)
    # Extract identifiers, keywords, symbols
    tokens = re.findall(r"[a-zA-Z_][a-zA-Z0-9_]*|[0-9]+|==|!=|<=|>=|&&|\|\||[{}()\[\];+\-*/%=<>!]", code)
    return tokens


def compute_code_similarity(code_a: str, code_b: str, n_gram_size: int = 4, **kwargs) -> float:
    """
    Computes code-aware token n-gram Jaccard similarity.
    Treats structural patterns as similarity signals.
    """
    if "n" in kwargs:
        n_gram_size = kwargs["n"]
    tokens_a = tokenize_code(code_a)
    tokens_b = tokenize_code(code_b)

    if len(tokens_a) < n_gram_size or len(tokens_b) < n_gram_size:
        return 0.0

    ngrams_a = set(tuple(tokens_a[i:i + n_gram_size]) for i in range(len(tokens_a) - n_gram_size + 1))
    ngrams_b = set(tuple(tokens_b[i:i + n_gram_size]) for i in range(len(tokens_b) - n_gram_size + 1))

    intersection = len(ngrams_a.intersection(ngrams_b))
    union = len(ngrams_a.union(ngrams_b))

    return intersection / union if union > 0 else 0.0


def analyze_similarity(
    project_text: str,
    reference_texts: Dict[str, str],
    threshold: float = 0.65
) -> Dict[str, Any]:
    """
    Compare project text against a dictionary of reference texts (problem descriptions, past projects).
    Returns flagged matches that exceed the similarity threshold.
    """
    matches = []
    for ref_id, ref_content in reference_texts.items():
        sim, terms = compute_tf_idf_similarity(project_text, ref_content)
        if sim >= threshold:
            matches.append({
                "reference_id": ref_id,
                "similarity": round(sim, 4),
                "top_shared_terms": terms,
                "requires_human_review": True
            })

    return {
        "highest_similarity": max((m["similarity"] for m in matches), default=0.0),
        "flagged_matches": matches,
        "policy_note": (
            "Similarity scores are calculated via TF-IDF and n-gram overlap to assist human judges. "
            "They serve as signals for review, not automated proof of plagiarism or lack of novelty."
        )
    }
