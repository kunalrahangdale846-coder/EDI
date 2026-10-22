"""
DevCollab Pro - Java Language Adapter
Detects Maven (pom.xml), Gradle (build.gradle), and JUnit test patterns.
"""

from pathlib import Path
from typing import Dict, Any, List
from .base import LanguageAdapter


class JavaAdapter(LanguageAdapter):
    @property
    def name(self) -> str:
        return "Java"

    def detect(self, project_root: Path) -> bool:
        java_files = list(project_root.rglob("*.java"))
        return len(java_files) > 0 or (project_root / "pom.xml").exists() or (project_root / "build.gradle").exists()

    def analyze_syntax(self, project_root: Path) -> Dict[str, Any]:
        java_files = [f for f in project_root.rglob("*.java") if ".git" not in f.parts and "target" not in f.parts]
        return {
            "valid": True,
            "syntax_errors": [],
            "files_parsed": len(java_files),
            "total_files": len(java_files)
        }

    def discover_manifests(self, project_root: Path) -> List[Dict[str, Any]]:
        manifests = []
        for name in ("pom.xml", "build.gradle", "build.gradle.kts"):
            for m in project_root.rglob(name):
                if ".git" not in m.parts:
                    manifests.append({"name": m.name, "path": str(m.relative_to(project_root))})
        return manifests

    def discover_tests(self, project_root: Path) -> Dict[str, Any]:
        test_files = []
        for f in project_root.rglob("*.java"):
            if ".git" not in f.parts:
                name_lower = f.name.lower()
                if "test" in name_lower or "src/test" in str(f).replace("\\", "/"):
                    test_files.append(str(f.relative_to(project_root)))
        return {
            "framework": "JUnit" if test_files else None,
            "test_files_count": len(test_files),
            "test_files": test_files,
            "has_tests": len(test_files) > 0
        }

    def discover_entrypoints(self, project_root: Path) -> List[Dict[str, Any]]:
        entrypoints = []
        for f in project_root.rglob("*.java"):
            if ".git" not in f.parts and "test" not in f.name.lower():
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    if "public static void main(String" in content:
                        entrypoints.append({"file": str(f.relative_to(project_root)), "type": "main_method"})
                except Exception:
                    pass
        return entrypoints

    def discover_routes(self, project_root: Path) -> List[Dict[str, Any]]:
        routes = []
        for f in project_root.rglob("*.java"):
            if ".git" not in f.parts and "test" not in f.name.lower():
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    if "@GetMapping" in content or "@PostMapping" in content or "@RequestMapping" in content:
                        routes.append({"file": str(f.relative_to(project_root)), "type": "SpringController"})
                except Exception:
                    pass
        return routes

    def discover_models(self, project_root: Path) -> List[Dict[str, Any]]:
        models = []
        for f in project_root.rglob("*.java"):
            if ".git" not in f.parts and "test" not in f.name.lower():
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    if "@Entity" in content or "@Table" in content:
                        models.append({"file": str(f.relative_to(project_root)), "type": "JPAEntity"})
                except Exception:
                    pass
        return models
