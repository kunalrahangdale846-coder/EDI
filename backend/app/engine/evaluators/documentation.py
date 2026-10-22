"""
DevCollab Pro - Documentation & Setup Evaluator (5 points)
ISO/IEC 25010:2023 Usability (Learnability) & NASA SE Handbook Documentation Baseline
Scoring rules are deterministic and rule-based — no LLM rating of documentation quality.
"""

import re
from pathlib import Path
from typing import Dict, Any, List
from .base import BaseEvaluator
from ..models import CheckResult, CheckStatus

# Minimum README word count considered "substantial"
README_MIN_WORDS = 60
# Keywords in setup instructions (case-insensitive)
SETUP_KEYWORDS = ["install", "run", "usage", "setup", "requirement", "pip", "npm", "start", "configure", "build"]


class DocumentationEvaluator(BaseEvaluator):
    def __init__(self):
        super().__init__("documentation_setup")

    def run_checks(self, project_root: Path, context: Dict[str, Any]) -> List[CheckResult]:
        checks = []

        # 1. README Presence & Minimum Substance (2 pts)
        readme_files = []
        for name in ("README.md", "README.rst", "README.txt", "README"):
            for m in project_root.rglob(name):
                if ".git" not in m.parts:
                    readme_files.append(m)

        if readme_files:
            readme = readme_files[0]
            try:
                content = readme.read_text(encoding="utf-8", errors="replace")
                word_count = len(content.split())
                if word_count >= README_MIN_WORDS:
                    checks.append(CheckResult(
                        id="DOC_README_PRESENCE",
                        name="README Document Presence & Minimum Substance",
                        status=CheckStatus.PASS,
                        points_awarded=2.0,
                        points_possible=2.0,
                        evidence=f"README present ({readme.name}, {word_count} words). Meets minimum content threshold ({README_MIN_WORDS} words).",
                        file=str(readme.relative_to(project_root)),
                        metric_value={"word_count": word_count}
                    ))
                else:
                    checks.append(CheckResult(
                        id="DOC_README_PRESENCE",
                        name="README Document Presence & Minimum Substance",
                        status=CheckStatus.PASS,
                        points_awarded=1.0,
                        points_possible=2.0,
                        evidence=f"README present ({readme.name}) but sparse ({word_count} words < {README_MIN_WORDS} minimum). Consider expanding project description and context.",
                        file=str(readme.relative_to(project_root)),
                        metric_value={"word_count": word_count}
                    ))
            except Exception:
                checks.append(CheckResult(
                    id="DOC_README_PRESENCE",
                    name="README Document Presence & Minimum Substance",
                    status=CheckStatus.PASS,
                    points_awarded=1.0,
                    points_possible=2.0,
                    evidence="README file detected but content could not be parsed."
                ))
        else:
            checks.append(CheckResult(
                id="DOC_README_PRESENCE",
                name="README Document Presence & Minimum Substance",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=2.0,
                evidence="No README file (README.md, README.rst, or README.txt) found in submitted artifact."
            ))

        # 2. Setup & Execution Instructions (2 pts)
        readme_content = ""
        if readme_files:
            try:
                readme_content = readme_files[0].read_text(encoding="utf-8", errors="replace").lower()
            except Exception:
                pass

        setup_matches = [kw for kw in SETUP_KEYWORDS if kw in readme_content]
        has_code_block = "```" in readme_content or "    " in readme_content

        if len(setup_matches) >= 3 and has_code_block:
            checks.append(CheckResult(
                id="DOC_SETUP_INSTRUCTIONS",
                name="Setup & Execution Instructions",
                status=CheckStatus.PASS,
                points_awarded=2.0,
                points_possible=2.0,
                evidence=f"Clear setup instructions with code examples found. Keywords: {', '.join(setup_matches[:5])}."
            ))
        elif len(setup_matches) >= 2:
            checks.append(CheckResult(
                id="DOC_SETUP_INSTRUCTIONS",
                name="Setup & Execution Instructions",
                status=CheckStatus.PASS,
                points_awarded=1.0,
                points_possible=2.0,
                evidence=f"Basic setup instructions mentioned. Keywords: {', '.join(setup_matches)}. Missing step-by-step commands."
            ))
        else:
            # Also check for Makefile, Dockerfile, or shell scripts as implicit setup guides
            has_setup_scripts = any(
                (project_root / n).exists() for n in ("Makefile", "Dockerfile", "setup.sh", "install.sh", "start.sh")
            )
            if has_setup_scripts:
                checks.append(CheckResult(
                    id="DOC_SETUP_INSTRUCTIONS",
                    name="Setup & Execution Instructions",
                    status=CheckStatus.PASS,
                    points_awarded=1.0,
                    points_possible=2.0,
                    evidence="Setup automation scripts found (Makefile/Dockerfile/shell script). Recommend adding README instructions."
                ))
            else:
                checks.append(CheckResult(
                    id="DOC_SETUP_INSTRUCTIONS",
                    name="Setup & Execution Instructions",
                    status=CheckStatus.FAIL,
                    points_awarded=0.0,
                    points_possible=2.0,
                    evidence="No setup instructions, run commands, or build automation scripts found."
                ))

        # 3. Configuration & Architecture Overview (1 pt)
        has_config_docs = any([
            ".env.example" in (f.name for f in project_root.rglob("*.example")),
            (project_root / ".env.example").exists(),
            any("architecture" in f.stem.lower() or "config" in f.stem.lower()
                for f in project_root.rglob("*.md") if ".git" not in f.parts),
            (project_root / "docs").is_dir() and any((project_root / "docs").iterdir())
        ])

        if has_config_docs:
            checks.append(CheckResult(
                id="DOC_CONFIG_OVERVIEW",
                name="Configuration & Architecture Overview",
                status=CheckStatus.PASS,
                points_awarded=1.0,
                points_possible=1.0,
                evidence="Configuration template (.env.example) or architecture documentation detected."
            ))
        elif readme_files:
            checks.append(CheckResult(
                id="DOC_CONFIG_OVERVIEW",
                name="Configuration & Architecture Overview",
                status=CheckStatus.PASS,
                points_awarded=0.5,
                points_possible=1.0,
                evidence="README present but no separate configuration template or architecture overview found."
            ))
        else:
            checks.append(CheckResult(
                id="DOC_CONFIG_OVERVIEW",
                name="Configuration & Architecture Overview",
                status=CheckStatus.FAIL,
                points_awarded=0.0,
                points_possible=1.0,
                evidence="No configuration examples (.env.example) or architecture documentation detected."
            ))

        return checks
