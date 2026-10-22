"""
DevCollab Pro - Evaluation Rubric & Standards Specification
Rubric Version: 2.0.0

This module defines the 7 measurable software evaluation criteria,
their weights (totaling 100%), metric directions (benefit vs cost),
normalization thresholds, and traceability to established engineering standards:
- ISO/IEC 25010:2023 (Systems and software Quality Requirements and Evaluation)
- NASA Systems Engineering Handbook (NASA/SP-2016-6105 Rev 2)
- OWASP Application Security Verification Standard (ASVS v4.0.3)
"""

from typing import Dict, Any, List

RUBRIC_VERSION = "2.0.0"

# 7-Criterion Official Rubric Configuration totaling 100 points (100.0%)
RUBRIC_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "functional_correctness": {
        "id": "functional_correctness",
        "name": "Functional Correctness & Feature Completion",
        "weight": 35.0,  # 35% of total score
        "max_points": 35.0,
        "direction": "benefit",  # Higher is better
        "description": "Verification of requirement-linked features, runnable application entrypoint, API routes, data persistence, and domain business logic.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.1 Functional Suitability (Completeness, Correctness, Appropriateness)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) Appendix F: Requirements Traceability & Verification Matrix"
        ],
        "sub_checks": [
            {"id": "FC_ENTRYPOINT", "name": "Application Entrypoint Presence & Syntax", "points": 7.0},
            {"id": "FC_BUILD_MANIFEST", "name": "Dependency & Build Manifest", "points": 5.0},
            {"id": "FC_DOMAIN_LOGIC", "name": "Core Domain Logic Implementation", "points": 8.0},
            {"id": "FC_API_ROUTING", "name": "Routing & API Controller Interfaces", "points": 8.0},
            {"id": "FC_DATA_MODEL", "name": "Data Modeling & Persistence Structures", "points": 7.0},
        ]
    },
    "build_execution": {
        "id": "build_execution",
        "name": "Build & Execution",
        "weight": 15.0,  # 15% of total score
        "max_points": 15.0,
        "direction": "benefit",
        "description": "Syntactic validity, build configuration hygiene, lockfile compliance, and runnable status without crashing.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.8 Portability (Installability, Adaptability)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) §5.3 Product Implementation: Configuration Baseline"
        ],
        "sub_checks": [
            {"id": "BE_SYNTAX_VALIDITY", "name": "Source File Syntactic Validity (Parseable AST)", "points": 6.0},
            {"id": "BE_MANIFEST_HYGIENE", "name": "Manifest Validity & Pinned Versions", "points": 5.0},
            {"id": "BE_BUILD_SCRIPT", "name": "Build / Task Script Presence", "points": 4.0},
        ]
    },
    "reliability_testing": {
        "id": "reliability_testing",
        "name": "Reliability & Testing",
        "weight": 15.0,  # 15% of total score
        "max_points": 15.0,
        "direction": "benefit",
        "description": "Test suite presence, test discovery, assertion density, error recovery mechanisms, and pass rate when executed.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.4 Reliability (Maturity, Fault Tolerance, Recoverability)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) §5.4 Product Verification: Automated Verification"
        ],
        "sub_checks": [
            {"id": "RT_TEST_SUITE_PRESENCE", "name": "Automated Test Suite Presence & Discovery", "points": 6.0},
            {"id": "RT_ASSERTION_DENSITY", "name": "Test Assertions & Verification Density", "points": 4.0},
            {"id": "RT_ERROR_HANDLING", "name": "Exception Handling & Fault Recovery Patterns", "points": 5.0},
        ]
    },
    "performance_resource": {
        "id": "performance_resource",
        "name": "Performance & Resource Use",
        "weight": 10.0,  # 10% of total score
        "max_points": 10.0,
        "direction": "benefit",
        "description": "Algorithmic complexity profile, loop nesting levels, resource disposal hygiene, and potential memory/FD leakage.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.2 Performance Efficiency (Time Behavior, Resource Utilization, Capacity)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) §6.7 Technical Performance Measures (TPMs)"
        ],
        "sub_checks": [
            {"id": "PR_COMPLEXITY_HOTSPOTS", "name": "Absence of Deep Loop Nesting Hotspots (O(n^3)+)", "points": 5.0},
            {"id": "PR_RESOURCE_MANAGEMENT", "name": "Resource Cleanup & Context Management Hygiene", "points": 5.0},
        ]
    },
    "security_checks": {
        "id": "security_checks",
        "name": "Security & Vulnerability Analysis",
        "weight": 10.0,  # 10% of total score
        "max_points": 10.0,
        "direction": "benefit",
        "description": "Static security analysis detecting hardcoded secrets, injection vectors, unsafe shell commands, and insecure functions.",
        "standards": [
            "OWASP Application Security Verification Standard (ASVS v4.0.3) V2 Authentication, V5 Validation/Sanitization, V14 Config",
            "ISO/IEC 25010:2023 §4.2.6 Security (Confidentiality, Integrity, Non-repudiation, Authenticity)"
        ],
        "sub_checks": [
            {"id": "SEC_NO_HARDCODED_SECRETS", "name": "Absence of Hardcoded Secrets, Keys, and Tokens", "points": 4.0},
            {"id": "SEC_INJECTION_DEFENSE", "name": "Absence of Shell/SQL Injection Patterns", "points": 3.0},
            {"id": "SEC_CONFIG_HYGIENE", "name": "Secure Configuration & Safe Function Usage", "points": 3.0},
        ]
    },
    "code_quality_maintainability": {
        "id": "code_quality_maintainability",
        "name": "Code Quality & Maintainability",
        "weight": 10.0,  # 10% of total score
        "max_points": 10.0,
        "direction": "benefit",
        "description": "Cyclomatic complexity distribution, modularity, token duplication analysis, and static linter findings.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.7 Maintainability (Modularity, Reusability, Analysability, Modifiability)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) Appendix C: Structural Standards Compliance"
        ],
        "sub_checks": [
            {"id": "CQ_CYCLOMATIC_COMPLEXITY", "name": "Cyclomatic Complexity Control (Avg < 10, Max < 25)", "points": 4.0},
            {"id": "CQ_DUPLICATION_ANALYSIS", "name": "Code Duplication Prevention (< 10% duplication)", "points": 3.0},
            {"id": "CQ_MODULARITY", "name": "Architectural Modularity & Package Organization", "points": 3.0},
        ]
    },
    "documentation_setup": {
        "id": "documentation_setup",
        "name": "Documentation & Setup",
        "weight": 5.0,  # 5% of total score
        "max_points": 5.0,
        "direction": "benefit",
        "description": "README presence, installation guide, execution steps, and architecture overview.",
        "standards": [
            "ISO/IEC 25010:2023 §4.2.5 Usability (Learnability, User Error Protection)",
            "NASA Systems Engineering Handbook (SP-2016-6105 Rev 2) §5.3 Product Implementation: Documentation Baseline"
        ],
        "sub_checks": [
            {"id": "DOC_README_PRESENCE", "name": "README Document Presence & Minimum Substance", "points": 2.0},
            {"id": "DOC_SETUP_INSTRUCTIONS", "name": "Setup & Execution Instructions", "points": 2.0},
            {"id": "DOC_CONFIG_OVERVIEW", "name": "Configuration & Architecture Overview", "points": 1.0},
        ]
    }
}


def get_rubric(custom_weights: Dict[str, float] | None = None) -> Dict[str, Dict[str, Any]]:
    """
    Return the active rubric definitions. If custom_weights is provided and valid,
    overrides default weights. Custom weights must sum to 100.0 (within epsilon).
    """
    if not custom_weights:
        return RUBRIC_DEFINITIONS.copy()

    total = sum(custom_weights.values())
    if abs(total - 100.0) > 0.01:
        raise ValueError(f"Custom rubric weights must sum to 100.0, got {total}")

    rubric = {}
    for crit_id, crit_def in RUBRIC_DEFINITIONS.items():
        copied = crit_def.copy()
        if crit_id in custom_weights:
            copied["weight"] = custom_weights[crit_id]
            copied["max_points"] = custom_weights[crit_id]
        rubric[crit_id] = copied
    return rubric


def validate_weights(weights: Dict[str, Any]) -> bool:
    """Validate that weights cover all required criteria and sum to 100.0."""
    required = set(RUBRIC_DEFINITIONS.keys())
    provided = set(weights.keys())
    if required != provided:
        return False
    total = 0.0
    for v in weights.values():
        if isinstance(v, dict):
            total += float(v.get("weight", v.get("max_points", 0.0)))
        else:
            total += float(v)
    return abs(total - 100.0) < 0.01
