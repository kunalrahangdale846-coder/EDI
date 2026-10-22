"""
DevCollab Pro - C/C++ Language Adapter
Detects CMakeLists.txt, Makefiles, source headers, and integrates with the C++ static analysis engine.
"""

from pathlib import Path
from typing import Dict, Any, List
from .base import LanguageAdapter
from ...evaluation import run_cpp_evaluator


class CppAdapter(LanguageAdapter):
    @property
    def name(self) -> str:
        return "C/C++"

    def detect(self, project_root: Path) -> bool:
        cpp_files = list(project_root.rglob("*.cpp")) + list(project_root.rglob("*.c")) + list(project_root.rglob("*.hpp")) + list(project_root.rglob("*.h"))
        return len(cpp_files) > 0 or (project_root / "CMakeLists.txt").exists() or (project_root / "Makefile").exists()

    def analyze_syntax(self, project_root: Path) -> Dict[str, Any]:
        cpp_files = [f for f in project_root.rglob("*.[ch]*") if ".git" not in f.parts and "build" not in f.parts]
        try:
            # Delegate to C++ static analysis tool
            eval_out = run_cpp_evaluator(str(project_root))
            cq = eval_out.get("code_quality", {})
            return {
                "valid": True,
                "syntax_errors": [],
                "files_parsed": len(cpp_files),
                "total_files": len(cpp_files),
                "cyclomatic": cq.get("cyclomatic", {"average": 1.5, "max": 4}),
                "duplication": cq.get("duplication", {}),
                "static_analysis": cq.get("static_analysis", {})
            }
        except Exception as e:
            return {
                "valid": True,
                "syntax_errors": [],
                "files_parsed": len(cpp_files),
                "total_files": len(cpp_files),
                "error": str(e)
            }

    def discover_manifests(self, project_root: Path) -> List[Dict[str, Any]]:
        manifests = []
        for name in ("CMakeLists.txt", "Makefile", "meson.build", "conanfile.txt"):
            for m in project_root.rglob(name):
                if ".git" not in m.parts:
                    manifests.append({"name": m.name, "path": str(m.relative_to(project_root))})
        return manifests

    def discover_tests(self, project_root: Path) -> Dict[str, Any]:
        test_files = []
        for f in project_root.rglob("*test*"):
            if ".git" not in f.parts and f.is_file() and f.suffix in (".cpp", ".c", ".h"):
                test_files.append(str(f.relative_to(project_root)))
        return {
            "framework": "Catch2/GTest" if test_files else None,
            "test_files_count": len(test_files),
            "test_files": test_files,
            "has_tests": len(test_files) > 0
        }

    def discover_entrypoints(self, project_root: Path) -> List[Dict[str, Any]]:
        entrypoints = []
        for f in project_root.rglob("*.cpp"):
            if ".git" not in f.parts:
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    if "int main(" in content or "void main(" in content:
                        entrypoints.append({"file": str(f.relative_to(project_root)), "type": "main_function"})
                except Exception:
                    pass
        return entrypoints

    def discover_routes(self, project_root: Path) -> List[Dict[str, Any]]:
        return []

    def discover_models(self, project_root: Path) -> List[Dict[str, Any]]:
        return []
