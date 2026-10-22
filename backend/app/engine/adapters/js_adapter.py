"""
DevCollab Pro - JavaScript / TypeScript Language Adapter
Inspects Node.js, React, and TypeScript projects.
Discovers:
- package.json manifests & scripts
- Entrypoints (index.js, server.js, App.jsx, main.tsx)
- Routes (Express/Fastify/Next.js routes)
- Test suites (Jest, Vitest, Mocha)
"""

import json
import re
from pathlib import Path
from typing import Dict, Any, List
from .base import LanguageAdapter


class JSAdapter(LanguageAdapter):
    @property
    def name(self) -> str:
        return "JavaScript/TypeScript"

    def detect(self, project_root: Path) -> bool:
        js_files = list(project_root.rglob("*.js")) + list(project_root.rglob("*.jsx")) + list(project_root.rglob("*.ts")) + list(project_root.rglob("*.tsx"))
        return len(js_files) > 0 or (project_root / "package.json").exists()

    def analyze_syntax(self, project_root: Path) -> Dict[str, Any]:
        # Basic bracket and brace balance verification for JS/TS without executing node
        js_files = [
            f for f in project_root.rglob("*.[jt]s*")
            if ".git" not in f.parts and "node_modules" not in f.parts and "dist" not in f.parts and "build" not in f.parts
        ]
        errors = []
        parsed = 0

        for f in js_files:
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                # Basic delimiter balance check
                stack = []
                delims = {")": "(", "}": "{", "]": "["}
                for i, ch in enumerate(content):
                    if ch in "({[":
                        stack.append((ch, i))
                    elif ch in ")}]":
                        if not stack or stack[-1][0] != delims[ch]:
                            errors.append({
                                "file": str(f.relative_to(project_root)),
                                "error": f"Mismatched delimiter '{ch}' near char {i}"
                            })
                            break
                        stack.pop()
                parsed += 1
            except Exception as e:
                errors.append({"file": str(f.relative_to(project_root)), "error": str(e)})

        return {
            "valid": len(errors) == 0,
            "syntax_errors": errors[:5],
            "files_parsed": parsed,
            "total_files": len(js_files)
        }

    def discover_manifests(self, project_root: Path) -> List[Dict[str, Any]]:
        manifests = []
        pkg = project_root / "package.json"
        if pkg.exists():
            try:
                data = json.loads(pkg.read_text(encoding="utf-8", errors="replace"))
                manifests.append({
                    "name": "package.json",
                    "path": "package.json",
                    "scripts": list(data.get("scripts", {}).keys()),
                    "dependencies_count": len(data.get("dependencies", {})),
                    "devDependencies_count": len(data.get("devDependencies", {})),
                    "has_pinned_versions": (project_root / "package-lock.json").exists() or (project_root / "yarn.lock").exists() or (project_root / "pnpm-lock.yaml").exists()
                })
            except Exception:
                manifests.append({"name": "package.json", "path": "package.json", "error": "Invalid JSON"})
        return manifests

    def discover_tests(self, project_root: Path) -> Dict[str, Any]:
        test_files = []
        for f in project_root.rglob("*.[jt]s*"):
            if ".git" in f.parts or "node_modules" in f.parts or "dist" in f.parts:
                continue
            name_lower = f.name.lower()
            if ".test." in name_lower or ".spec." in name_lower or "__tests__" in f.parts:
                test_files.append(str(f.relative_to(project_root)))

        return {
            "framework": "Jest/Vitest/Mocha" if test_files else None,
            "test_files_count": len(test_files),
            "test_files": test_files,
            "has_tests": len(test_files) > 0
        }

    def discover_entrypoints(self, project_root: Path) -> List[Dict[str, Any]]:
        entrypoints = []
        for name in ("index.js", "server.js", "app.js", "main.js", "index.ts", "server.ts", "App.jsx", "main.tsx"):
            matches = list(project_root.rglob(name))
            for m in matches:
                if ".git" not in m.parts and "node_modules" not in m.parts:
                    entrypoints.append({"file": str(m.relative_to(project_root)), "type": "entrypoint"})
        return entrypoints

    def discover_routes(self, project_root: Path) -> List[Dict[str, Any]]:
        routes = []
        pattern = re.compile(r"(?:app|router)\.(get|post|put|delete|patch)\s*\(\s*['\"]([^'\"]+)['\"]", re.IGNORECASE)
        for f in project_root.rglob("*.[jt]s*"):
            if ".git" in f.parts or "node_modules" in f.parts or "test" in f.name.lower():
                continue
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                for match in pattern.finditer(content):
                    method, path = match.groups()
                    routes.append({"file": str(f.relative_to(project_root)), "method": method.upper(), "path": path})
            except Exception:
                pass
        return routes

    def discover_models(self, project_root: Path) -> List[Dict[str, Any]]:
        models = []
        # Prisma schema check
        prisma = list(project_root.rglob("schema.prisma"))
        for p in prisma:
            models.append({"file": str(p.relative_to(project_root)), "type": "Prisma"})

        # Mongoose / Sequelize schemas
        pattern = re.compile(r"new\s+mongoose\.Schema|sequelize\.define|class\s+\w+\s+extends\s+Model", re.IGNORECASE)
        for f in project_root.rglob("*.[jt]s*"):
            if ".git" in f.parts or "node_modules" in f.parts:
                continue
            try:
                content = f.read_text(encoding="utf-8", errors="replace")
                if pattern.search(content):
                    models.append({"file": str(f.relative_to(project_root)), "type": "Mongoose/Sequelize"})
            except Exception:
                pass
        return models
