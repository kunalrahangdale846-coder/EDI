"""
DevCollab Pro - Python Language Adapter
Safely parses Python AST without executing any untrusted code on the host.
Computes:
- Syntax validation via ast.parse
- Cyclomatic complexity per function
- Test discovery (test functions, assertion count)
- Architecture detection (entrypoints, routes, models)
"""

import ast
import os
import re
from pathlib import Path
from typing import Dict, Any, List, Optional
from .base import LanguageAdapter


class CyclomaticComplexityVisitor(ast.NodeVisitor):
    """Calculates McCabe Cyclomatic Complexity for Python AST."""
    def __init__(self):
        self.functions: List[Dict[str, Any]] = []

    def visit_FunctionDef(self, node: ast.FunctionDef):
        self._analyze_func(node)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):
        self._analyze_func(node)
        self.generic_visit(node)

    def _analyze_func(self, node):
        complexity = 1
        for child in ast.walk(node):
            if isinstance(child, (ast.If, ast.While, ast.For, ast.AsyncFor, ast.ExceptHandler)):
                complexity += 1
            elif isinstance(child, ast.BoolOp):
                complexity += len(child.values) - 1
            elif isinstance(child, ast.IfExp):
                complexity += 1
        self.functions.append({
            "name": node.name,
            "line": node.lineno,
            "complexity": complexity
        })


class PythonAdapter(LanguageAdapter):
    @property
    def name(self) -> str:
        return "Python"

    def detect(self, project_root: Path) -> bool:
        py_files = list(project_root.rglob("*.py"))
        return len(py_files) > 0 or (project_root / "requirements.txt").exists() or (project_root / "pyproject.toml").exists()

    def analyze_syntax(self, project_root: Path) -> Dict[str, Any]:
        py_files = [f for f in project_root.rglob("*.py") if ".git" not in f.parts and "__pycache__" not in f.parts]
        errors = []
        parsed = 0
        all_complexities = []

        for f in py_files:
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                tree = ast.parse(content, filename=str(f))
                parsed += 1

                # Calculate cyclomatic complexity
                visitor = CyclomaticComplexityVisitor()
                visitor.visit(tree)
                for func in visitor.functions:
                    func["file"] = str(f.relative_to(project_root))
                    all_complexities.append(func)

            except SyntaxError as e:
                errors.append({
                    "file": str(f.relative_to(project_root)),
                    "line": e.lineno or 1,
                    "error": str(e.msg)
                })

        avg_complexity = sum(c["complexity"] for c in all_complexities) / len(all_complexities) if all_complexities else 1.0
        max_complexity = max((c["complexity"] for c in all_complexities), default=1)
        high_complexity = [c for c in all_complexities if c["complexity"] > 10]

        return {
            "valid": len(errors) == 0,
            "syntax_errors": errors,
            "files_parsed": parsed,
            "total_files": len(py_files),
            "cyclomatic": {
                "average": round(avg_complexity, 2),
                "max": max_complexity,
                "high_complexity_count": len(high_complexity),
                "high_complexity_functions": high_complexity[:5]
            }
        }

    def discover_manifests(self, project_root: Path) -> List[Dict[str, Any]]:
        manifest_names = ["requirements.txt", "pyproject.toml", "Pipfile", "setup.py", "environment.yml"]
        manifests = []
        for name in manifest_names:
            matches = list(project_root.rglob(name))
            for m in matches:
                if ".git" in m.parts:
                    continue
                try:
                    lines = m.read_text(encoding="utf-8", errors="replace").splitlines()
                    manifests.append({
                        "name": m.name,
                        "path": str(m.relative_to(project_root)),
                        "line_count": len(lines),
                        "has_pinned_versions": any("==" in line for line in lines)
                    })
                except Exception:
                    pass
        return manifests

    def discover_tests(self, project_root: Path) -> Dict[str, Any]:
        test_files = []
        test_funcs = []
        assertion_count = 0

        for f in project_root.rglob("*.py"):
            if ".git" in f.parts or "__pycache__" in f.parts:
                continue
            name_lower = f.name.lower()
            if name_lower.startswith("test_") or name_lower.endswith("_test.py") or "tests" in f.parts:
                test_files.append(str(f.relative_to(project_root)))
                try:
                    content = f.read_text(encoding="utf-8", errors="replace")
                    tree = ast.parse(content)
                    for node in ast.walk(tree):
                        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test"):
                            test_funcs.append({"name": node.name, "file": str(f.relative_to(project_root)), "line": node.lineno})
                        elif isinstance(node, ast.Assert):
                            assertion_count += 1
                except Exception:
                    pass

        return {
            "framework": "pytest/unittest" if test_files else None,
            "test_files_count": len(test_files),
            "test_files": test_files,
            "test_cases_count": len(test_funcs),
            "test_cases": test_funcs,
            "assertion_count": assertion_count,
            "has_tests": len(test_funcs) > 0 or len(test_files) > 0
        }

    def discover_entrypoints(self, project_root: Path) -> List[Dict[str, Any]]:
        entrypoints = []
        for f in project_root.rglob("*.py"):
            if ".git" in f.parts or "__pycache__" in f.parts or "test" in f.name.lower():
                continue
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                if '__name__ == "__main__"' in content or "__name__ == '__main__'" in content:
                    entrypoints.append({
                        "file": str(f.relative_to(project_root)),
                        "type": "main_guard"
                    })
                elif f.name in ("main.py", "app.py", "manage.py", "wsgi.py", "asgi.py", "server.py"):
                    entrypoints.append({
                        "file": str(f.relative_to(project_root)),
                        "type": "standard_name"
                    })
            except Exception:
                pass
        return entrypoints

    def discover_routes(self, project_root: Path) -> List[Dict[str, Any]]:
        routes = []
        route_pattern = re.compile(r"@[\w.]*\.(get|post|put|delete|patch|route)\s*\(\s*['\"]([^'\"]+)['\"]", re.IGNORECASE)
        for f in project_root.rglob("*.py"):
            if ".git" in f.parts or "test" in f.name.lower():
                continue
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                for match in route_pattern.finditer(content):
                    method, path = match.groups()
                    routes.append({
                        "file": str(f.relative_to(project_root)),
                        "method": method.upper(),
                        "path": path
                    })
            except Exception:
                pass
        return routes

    def discover_models(self, project_root: Path) -> List[Dict[str, Any]]:
        models = []
        for f in project_root.rglob("*.py"):
            if ".git" in f.parts or "test" in f.name.lower():
                continue
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                tree = ast.parse(content)
                for node in ast.walk(tree):
                    if isinstance(node, ast.ClassDef):
                        bases = [b.id for b in node.bases if isinstance(b, ast.Name)]
                        attr_bases = [b.attr for b in node.bases if isinstance(b, ast.Attribute)]
                        all_bases = bases + attr_bases
                        if any(b in ("Model", "Base", "BaseModel", "Schema", "Document") for b in all_bases):
                            models.append({
                                "file": str(f.relative_to(project_root)),
                                "name": node.name,
                                "line": node.lineno
                            })
            except Exception:
                pass
        return models
