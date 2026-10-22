"""
DevCollab Pro - Language Adapter Base Interface
Defines the contract for language-specific static analysis, test discovery, and manifest inspection.
"""

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Dict, Any, List, Optional


class LanguageAdapter(ABC):
    """Abstract base class for language-specific analysis adapters."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Name of the programming language / ecosystem."""
        pass

    @abstractmethod
    def detect(self, project_root: Path) -> bool:
        """Return True if the project contains significant code in this language."""
        pass

    @abstractmethod
    def analyze_syntax(self, project_root: Path) -> Dict[str, Any]:
        """
        Safely check syntax without executing untrusted code on the host.
        Returns {'valid': bool, 'syntax_errors': List[Dict], 'files_parsed': int}.
        """
        pass

    @abstractmethod
    def discover_manifests(self, project_root: Path) -> List[Dict[str, Any]]:
        """Find and parse build manifests, package files, and dependencies."""
        pass

    @abstractmethod
    def discover_tests(self, project_root: Path) -> Dict[str, Any]:
        """Discover automated test files, test cases, and assertion counts."""
        pass

    @abstractmethod
    def discover_entrypoints(self, project_root: Path) -> List[Dict[str, Any]]:
        """Find executable application entrypoints."""
        pass

    @abstractmethod
    def discover_routes(self, project_root: Path) -> List[Dict[str, Any]]:
        """Find API routes, HTTP handlers, or controller interfaces."""
        pass

    @abstractmethod
    def discover_models(self, project_root: Path) -> List[Dict[str, Any]]:
        """Find database models, schemas, or persistence entities."""
        pass
