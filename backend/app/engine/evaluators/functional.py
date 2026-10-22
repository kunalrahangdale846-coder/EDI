"""
DevCollab Pro - Functional Correctness & Feature Completion Evaluator (35 points)
ISO/IEC 25010:2023 Functional Suitability & NASA SE Handbook Requirements Traceability
"""

from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus


class FunctionalEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("functional_correctness")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        adapter = context.get("adapter")
        checks = []

        # 1. Application Entrypoint (7 pts)
        entrypoints = adapter.discover_entrypoints(project_root) if adapter else []
        if entrypoints:
            ep_file = entrypoints[0]["file"]
            checks.append(CheckResult(
                id="FC_ENTRYPOINT",
                name="Application Entrypoint Presence & Syntax",
                status=CheckStatus.PASS,
                points_awarded=7.0,
                points_possible=7.0,
                evidence=f"Detected runnable application entrypoint at {ep_file}",
                file=ep_file
            ))
        else:
            checks.append(CheckResult(
                id="FC_ENTRYPOINT",
                name="Application Entrypoint Presence & Syntax",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=7.0,
                evidence="No standard runnable application entrypoint (e.g. main.py, app.py, index.js, main.cpp) detected."
            ))

        # 2. Build & Dependency Manifest (5 pts)
        manifests = adapter.discover_manifests(project_root) if adapter else []
        if manifests:
            m_name = manifests[0]["name"]
            checks.append(CheckResult(
                id="FC_BUILD_MANIFEST",
                name="Dependency & Build Manifest",
                status=CheckStatus.PASS,
                points_awarded=5.0,
                points_possible=5.0,
                evidence=f"Detected project build manifest: {m_name}",
                file=manifests[0].get("path")
            ))
        else:
            checks.append(CheckResult(
                id="FC_BUILD_MANIFEST",
                name="Dependency & Build Manifest",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=5.0,
                evidence="No dependency or build manifest (e.g. requirements.txt, package.json, CMakeLists.txt) found."
            ))

        # 3. Domain Logic Implementation (8 pts)
        src_files = [
            f for f in project_root.rglob("*")
            if f.is_file() and f.suffix in (".py", ".js", ".ts", ".jsx", ".tsx", ".cpp", ".c", ".java")
            and ".git" not in f.parts and "test" not in f.name.lower() and "node_modules" not in f.parts
        ]
        has_logic = len(src_files) >= 2
        if has_logic:
            checks.append(CheckResult(
                id="FC_DOMAIN_LOGIC",
                name="Core Domain Logic Implementation",
                status=CheckStatus.PASS,
                points_awarded=8.0,
                points_possible=8.0,
                evidence=f"Detected modular domain logic across {len(src_files)} functional source file(s)."
            ))
        elif len(src_files) == 1:
            checks.append(CheckResult(
                id="FC_DOMAIN_LOGIC",
                name="Core Domain Logic Implementation",
                status=CheckStatus.PASS,
                points_awarded=5.0,
                points_possible=8.0,
                evidence=f"Single source file found ({src_files[0].name}). Minimal domain logic separation."
            ))
        else:
            checks.append(CheckResult(
                id="FC_DOMAIN_LOGIC",
                name="Core Domain Logic Implementation",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=8.0,
                evidence="No domain source code files detected."
            ))

        # 4. API & Routing Interface (8 pts)
        routes = adapter.discover_routes(project_root) if adapter else []
        if routes:
            checks.append(CheckResult(
                id="FC_API_ROUTING",
                name="Routing & API Controller Interfaces",
                status=CheckStatus.PASS,
                points_awarded=8.0,
                points_possible=8.0,
                evidence=f"Detected {len(routes)} API route handler(s) / endpoint controller(s) (e.g. {routes[0]['method']} {routes[0]['path']}).",
                file=routes[0].get("file")
            ))
        else:
            # Check for CLI command interfaces
            cli_indicators = any("argparse" in f.read_text(encoding="utf-8", errors="replace") or "click" in f.read_text(encoding="utf-8", errors="replace") for f in src_files[:5])
            if cli_indicators:
                checks.append(CheckResult(
                    id="FC_API_ROUTING",
                    name="Routing & API Controller Interfaces",
                    status=CheckStatus.PASS,
                    points_awarded=6.0,
                    points_possible=8.0,
                    evidence="Detected Command Line Interface (CLI) argument parsing and dispatch."
                ))
            else:
                checks.append(CheckResult(
                    id="FC_API_ROUTING",
                    name="Routing & API Controller Interfaces",
                    status=CheckStatus.FAIL,
                    points_awarded=2.0,
                    points_possible=8.0,
                    evidence="No HTTP route decorators or CLI command dispatch interfaces detected."
                ))

        # 5. Data Modeling & Persistence (7 pts)
        models = adapter.discover_models(project_root) if adapter else []
        sql_files = list(project_root.rglob("*.sql"))
        if models:
            checks.append(CheckResult(
                id="FC_DATA_MODEL",
                name="Data Modeling & Persistence Structures",
                status=CheckStatus.PASS,
                points_awarded=7.0,
                points_possible=7.0,
                evidence=f"Detected data model definitions (e.g. class {models[0]['name']}).",
                file=models[0].get("file")
            ))
        elif sql_files:
            checks.append(CheckResult(
                id="FC_DATA_MODEL",
                name="Data Modeling & Persistence Structures",
                status=CheckStatus.PASS,
                points_awarded=6.0,
                points_possible=7.0,
                evidence=f"Detected SQL schema / migration scripts ({sql_files[0].name}).",
                file=str(sql_files[0].relative_to(project_root))
            ))
        else:
            checks.append(CheckResult(
                id="FC_DATA_MODEL",
                name="Data Modeling & Persistence Structures",
                status=CheckStatus.FAIL,
                points_awarded=2.0,
                points_possible=7.0,
                evidence="No explicit database models, ORM schemas, or SQL scripts found."
            ))

        return checks
