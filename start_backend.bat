@echo off
cd /d "%~dp0\backend"

if not exist ".env" (
    echo [WARNING] backend\.env not found. Copy backend\.env.example to backend\.env and set your MySQL credentials.
)

echo Starting DevCollab Pro backend on http://127.0.0.1:8000 ...
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m uvicorn app.main:app --reload --port 8000
) else (
    python -m uvicorn app.main:app --reload --port 8000
)
