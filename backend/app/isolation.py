import os
import shutil
import subprocess
from typing import Dict, Any, Optional
from pathlib import Path


class IsolationManager:
    """
    Manages safe isolation for untrusted student submissions.
    Enforces non-root execution, CPU, memory, and network limits inside containers.
    If containerized isolation is unavailable, explicitly disallows running untrusted code on the host.
    """

    def __init__(self):
        self._docker_path = shutil.which("docker")
        self._docker_available = self._test_docker()

    def _test_docker(self) -> bool:
        if not self._docker_path:
            return False
        try:
            res = subprocess.run(
                ["docker", "info"],
                capture_output=True,
                timeout=5,
                check=False
            )
            return res.returncode == 0
        except Exception:
            return False

    @property
    def is_isolation_available(self) -> bool:
        return self._docker_available

    def get_isolation_status(self) -> Dict[str, Any]:
        return {
            "isolation_available": self._docker_available,
            "engine": "docker" if self._docker_available else "none",
            "host_os": os.name,
            "policy": "strict_no_host_execution",
            "limitation": (
                None if self._docker_available else
                "Container sandbox (Docker) is not available on this host. "
                "Untrusted code execution (running student scripts/binaries) is prohibited "
                "directly on the host machine to prevent system compromise. Static code analysis "
                "and structural evaluation remain fully active."
            )
        }

    def run_isolated_test(
        self,
        project_dir: Path,
        command: list[str],
        timeout_seconds: int = 30
    ) -> Dict[str, Any]:
        """
        Execute command inside an isolated container sandbox if available.
        If unavailable, rejects execution safely and returns an explicit limitation report.
        """
        if not self._docker_available:
            return {
                "executed": False,
                "status": "SKIPPED_ISOLATION_UNAVAILABLE",
                "exit_code": -1,
                "stdout": "",
                "stderr": (
                    "Execution prohibited: Safe container sandbox (Docker) is not running on this host. "
                    "Running untrusted student code directly on the host operating system is prohibited."
                ),
                "limitation": self.get_isolation_status()["limitation"],
            }

        # If Docker IS available:
        # Run with --network none, memory limit 512MB, CPU limit 1.0, non-root user (1000:1000), read-only mounts
        container_cmd = [
            "docker", "run", "--rm",
            "--network", "none",
            "--memory", "512m",
            "--cpus", "1.0",
            "--pids-limit", "64",
            "-v", f"{str(project_dir.resolve())}:/workspace:ro",
            "-w", "/workspace",
            "--user", "1000:1000",
            "python:3.11-slim",
        ] + command

        try:
            proc = subprocess.run(
                container_cmd,
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
                check=False
            )
            return {
                "executed": True,
                "status": "COMPLETED" if proc.returncode == 0 else "FAILED",
                "exit_code": proc.returncode,
                "stdout": proc.stdout,
                "stderr": proc.stderr,
                "limitation": None,
            }
        except subprocess.TimeoutExpired:
            return {
                "executed": True,
                "status": "TIMEOUT",
                "exit_code": 124,
                "stdout": "",
                "stderr": f"Execution timed out after {timeout_seconds} seconds.",
                "limitation": None,
            }
        except Exception as e:
            return {
                "executed": False,
                "status": "FAILED",
                "exit_code": -1,
                "stdout": "",
                "stderr": f"Container execution error: {e}",
                "limitation": None,
            }


# Singleton instance
isolation_manager = IsolationManager()
