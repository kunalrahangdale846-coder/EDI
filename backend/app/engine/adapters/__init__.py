"""
DevCollab Pro - Language Adapters Registry
"""

from typing import List
from pathlib import Path
from .base import LanguageAdapter
from .python_adapter import PythonAdapter
from .js_adapter import JSAdapter
from .cpp_adapter import CppAdapter
from .java_adapter import JavaAdapter

ADAPTERS: List[LanguageAdapter] = [
    PythonAdapter(),
    JSAdapter(),
    CppAdapter(),
    JavaAdapter(),
]


def get_adapter_for_project(project_root: Path) -> LanguageAdapter:
    """Return the primary language adapter detected for the project."""
    for adapter in ADAPTERS:
        if adapter.detect(project_root):
            return adapter
    # Fallback to Python if nothing detected
    return ADAPTERS[0]


def get_all_applicable_adapters(project_root: Path) -> List[LanguageAdapter]:
    """Return all adapters that detect code in this project (for polyglot repos)."""
    applicable = [a for a in ADAPTERS if a.detect(project_root)]
    return applicable if applicable else [ADAPTERS[0]]
