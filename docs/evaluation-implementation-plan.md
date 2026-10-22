# DevCollab Pro — Automated Evaluation Audit & Implementation Plan

> **Scope**: Diagnostic audit of the existing codebase to identify why project evaluation finishes instantly, appears to evaluate the developer's local repository, and lacks full end-to-end integration. Formulates a minimal, non-disruptive implementation plan.

---

## A. Current Architecture & Relevant File Paths

DevCollab Pro uses a decoupled three-tier architecture:

```
[React 19 + Tailwind SPA] (Port 5173)
           │
           ▼  HTTP REST (JWT Bearer Auth)
[FastAPI Backend] (Port 8000)
     ├── SQLAlchemy / PyMySQL ──► [MySQL Database: devcollab] (Port 3306)
     └── Subprocess IPC ────────► [C++ Evaluator Engine] (evaluator.exe)
```

### Key Modules and File Paths

1. **Frontend (`frontend/`)**:
   - Routes & Navigation: [`frontend/src/routes/AppRoutes.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/routes/AppRoutes.jsx)
   - API Client: [`frontend/src/services/api.js`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/services/api.js)
   - Authentication Context: [`frontend/src/context/AuthContext.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/context/AuthContext.jsx)
   - Student Project Submission: [`frontend/src/pages/SubmitProject.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/SubmitProject.jsx)
   - Student Hackathon Registration: [`frontend/src/Components/hackathon/HackathonRegister.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/Components/hackathon/HackathonRegister.jsx)
   - Evaluation Report View: [`frontend/src/pages/EvaluationReport.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/EvaluationReport.jsx)
   - Organizer Evaluation Panel: [`frontend/src/pages/EvaluationSection.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/EvaluationSection.jsx)
   - Role Dashboard & Leaderboard: [`frontend/src/pages/Dashboard.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/Dashboard.jsx), [`frontend/src/pages/Leaderboard.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/Leaderboard.jsx)

2. **Backend (`backend/`)**:
   - API Router & Endpoints: [`backend/app/main.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py)
   - Database Connection & Execution: [`backend/app/database.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/database.py)
   - C++ Evaluator Adapter: [`backend/app/evaluation.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/evaluation.py)
   - Startup Batch Script: [`start_backend.bat`](file:///c:/Users/admin/OneDrive/Desktop/EDI/start_backend.bat)
   - Seed Script: [`backend/seed.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/seed.py)
   - Local Upload Fallbacks: `backend/uploads/` (contains 14 test zip archives)

3. **Evaluation Engine (`cpp-evaluator/`)**:
   - Evaluator Core (OOP Models & Analyzers): [`cpp-evaluator/src/main.cpp`](file:///c:/Users/admin/OneDrive/Desktop/EDI/cpp-evaluator/src/main.cpp)
   - CMake Build: [`cpp-evaluator/CMakeLists.txt`](file:///c:/Users/admin/OneDrive/Desktop/EDI/cpp-evaluator/CMakeLists.txt)
   - Compiled Executable: `cpp-evaluator/evaluator.exe`

4. **Database Schemas (`database/`)**:
   - Core Schema: [`database/mysql_schema.sql`](file:///c:/Users/admin/OneDrive/Desktop/EDI/database/mysql_schema.sql)
   - Hackathon Workflow Tables: [`database/workflow_migration.sql`](file:///c:/Users/admin/OneDrive/Desktop/EDI/database/workflow_migration.sql)
   - Test Cases Schema & Seed: [`database/evaluation_workflow_migration.sql`](file:///c:/Users/admin/OneDrive/Desktop/EDI/database/evaluation_workflow_migration.sql), [`database/workflow_test_cases_seed.sql`](file:///c:/Users/admin/OneDrive/Desktop/EDI/database/workflow_test_cases_seed.sql)

---

## B. Exact Root Causes of the Local-Repository Evaluation Problem

### 1. Hardcoded Self-Evaluating Feature Checklist in C++ Evaluator
In [`cpp-evaluator/src/main.cpp`](file:///c:/Users/admin/OneDrive/Desktop/EDI/cpp-evaluator/src/main.cpp#L607-L715), `FunctionalityEvaluator::evaluateFeatures` scans files for 10 hardcoded string patterns:
- `"jwt"`, `"password_hash"`, `"bcrypt"` (Authentication)
- `"participant"`, `"student"` (Student Registration)
- `"organizer"`, `"require_organizer"` (Organizer Registration)
- `"dashboard"` (Role-based Dashboard)
- `"submission"`, `"submit_project"`, `"upload_submission"` (Project Submission)
- `".zip"`, `"zipfile"` (ZIP Upload Handling)
- `"submission_id"` (Submission Record Storage)
- `"evaluation"`, `"evaluator"`, `"score"` (Evaluation Engine)
- `"mysql"`, `"sqlalchemy"`, `"execute("` (Database Interaction)
- `"get_evaluation"`, `"evaluation_report"` (Evaluation Result Retrieval)

**Impact**: These 10 features represent the DevCollab Pro platform itself, not hackathon problem statements. When run during initial development against the developer's `EDI` workspace, it passed 100%. When any student project (e.g. oil spill detector, machine learning model, mobile app) is uploaded, the report claims missing features like "No student role handling found" or "No ZIP processing found", creating the false appearance that the developer's local repo was being evaluated.

### 2. Static Regex Matching Instead of Actual Test Execution (Instant Completion)
In [`cpp-evaluator/src/main.cpp`](file:///c:/Users/admin/OneDrive/Desktop/EDI/cpp-evaluator/src/main.cpp#L568-L603), `FunctionalityEvaluator::evaluateTests` searches for regex patterns `def test_`, `it(`, `test(`, or `TEST(`.
- It does **not** compile C++, execute pytest/jest, or run tests against problem test cases.
- If matches are found, it sets `passedTests_ = totalTests_` (100% pass rate) statically without running anything.
- If no matches are found, it outputs 0.
- Because it only performs simple text searches over source files in memory, execution finishes in under 50ms ("instantly").

### 3. Complete Absence of GitHub Repository Cloner/Downloader
- The submission form ([`SubmitProject.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/SubmitProject.jsx#L105-L111)) only accepts `.zip` files.
- The API endpoint [`/api/hackathons/{hackathon_id}/submissions`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py#L764) only accepts `UploadFile`.
- The `workflow_submissions` table has no `repository_url` or `github_url` column.
- No `git clone` or GitHub archive download logic exists in the backend.

### 4. Problem Statement Test Cases Never Passed to the Evaluator
- `database/workflow_test_cases` contains real I/O test cases (e.g. `add_two_numbers` with inputs/expected outputs).
- In [`backend/app/main.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py#L214-L222), `evaluate_workflow_submission` calls `run_cpp_evaluator(str(target_dir))` without fetching or providing any test cases.
- In [`backend/app/evaluation.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/evaluation.py#L23-L46), `run_cpp_evaluator` accepts an optional `testcases` argument, but completely ignores it and executes `evaluator.exe <project_dir>` with no test arguments.

### 5. Local Path Fallbacks and Fixture Leaks
- [`backend/app/main.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py#L971-L976): `re_evaluate_submission` falls back to `LOCAL_UPLOADS / f"{sub['submission_id']}.zip"` located in the local developer workspace `backend/uploads/`.
- [`backend/seed.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/seed.py#L106-L130): Seeds submissions with `file_path = NULL` and fixed hardcoded scores (17.6, 16.8, etc.), which fail re-evaluation if clicked.
- [`cpp-evaluator/evaluator.exe`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/evaluation.py#L16): Resolves relative to repo root paths.

---

## C. Existing Evaluation Behavior vs. Required Behavior

| Component / Behavior | Existing Behavior | Required Behavior |
| :--- | :--- | :--- |
| **Submission Types** | ZIP upload only; file stored on local filesystem or temp directory. | ZIP upload AND GitHub repository URL cloning/download. |
| **Functionality Testing** | Checks for 10 hardcoded DevCollab platform feature keywords; regex-counts unit test strings; assumes 100% pass without execution. | Real functional test execution based on problem domain / problem test cases, or language-specific automated test runners (pytest / ctest / node:test). |
| **Execution Duration** | 20–50 ms (pure in-memory string scanning). | Realistic test execution time (1–15 seconds) with proper subprocess timeout and isolated workspace. |
| **Code Quality Scoring** | Cyclomatic complexity + 4-line block duplication + static regex AST analysis. Good structure, but only 2 of 9 criteria are auto-evaluated. | Keep and enhance the 2 automated criteria (Functionality 30%, Code Quality 15%), provide clear rubric integration for remaining 7 criteria. |
| **Organizer Scoring vs Auto-Scores** | Manual scoring (`POST /api/organizer/evaluations/{id}`) creates a separate row with `details_json = NULL`, overwriting and wiping out automated scores. | Unified evaluation record: merges automated criteria (Functionality + Code Quality) with manual organizer criteria without data loss. |
| **Private Notes / Reports** | Private notes stored in DB but report display is not role-scoped. | Private notes visible only to organizers; students see only criterion scores, breakdown, and public feedback. |

---

## D. Missing Modules and Database Changes

### 1. Database Schema Additions (`workflow_evaluations` & `workflow_submissions`)
In [`database/workflow_migration.sql`](file:///c:/Users/admin/OneDrive/Desktop/EDI/database/workflow_migration.sql#L81-L116):
- `workflow_submissions`: Needs `repository_url VARCHAR(500) NULL` to support GitHub submissions.
- `workflow_evaluations`: The base migration is missing:
  - `code_quality_raw DECIMAL(6,2)`
  - `code_quality_weighted DECIMAL(6,2)`
  - `details_json LONGTEXT`
  - (These are used in `backend/app/main.py` but absent from `database/workflow_migration.sql`).

### 2. Backend Modules Needed
- **`backend/app/git_service.py`**: Helper to validate GitHub repository URLs, sanitize names, and clone or fetch ZIP archives into the evaluation workspace.
- **Dynamic Criterion Evaluator Configuration**: Allow the functionality evaluator to run test cases defined for that specific `problem_statement_id` (from `workflow_test_cases`), rather than platform self-inspection keywords.
- **Evaluation Merge Logic**: In `POST /api/organizer/evaluations/{submission_id}`, update existing evaluation row rather than inserting an empty row that loses `details_json`.

### 3. Frontend Adjustments
- **`SubmitProject.jsx`**: Add a toggle tab to submit either a **ZIP file** or a **GitHub Repository URL**.
- **`EvaluationReport.jsx`**: Ensure private judge notes are strictly concealed from student view (`user.role !== 'ORGANIZER'`).

---

## E. Minimal Ordered Implementation Plan

### Step 1: Database Migration Alignment
1. Create `database/evaluation_rubric_migration.sql` ensuring:
   - `workflow_submissions` has `repository_url VARCHAR(500) NULL`.
   - `workflow_evaluations` has `code_quality_raw`, `code_quality_weighted`, `details_json`, and all 9 rubric score columns.

### Step 2: GitHub Repository Ingestion in Backend
1. Create `backend/app/git_service.py`:
   - Validates public `https://github.com/user/repo` URLs.
   - Clones with `--depth 1` into `WORKSPACE_DIR / submission_id` or downloads the GitHub zip archive via `urllib.request`.
2. Update `create_workflow_submission` in [`backend/app/main.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py):
   - Accept either `file: UploadFile | None` or `github_url: str | None`.
   - Store `repository_url` in `workflow_submissions`.

### Step 3: Remove Developer-Repo Hardcoding from Evaluator
1. Refactor `FunctionalityEvaluator::evaluateFeatures` in [`cpp-evaluator/src/main.cpp`](file:///c:/Users/admin/OneDrive/Desktop/EDI/cpp-evaluator/src/main.cpp):
   - Replace the DevCollab platform checklist (jwt, auth, organizer, participant, etc.) with general software project architecture checks (Entrypoint presence, Build/Config files, Package manifests, Modularity/Separation of concerns, Error handling, Database/Model layer, Documentation/README).
2. Wire real test-case execution or problem-specific checks:
   - Pass test cases from `workflow_test_cases` into the evaluator via JSON manifest or argument.
   - For projects with unit tests, execute or verify language test runners (e.g. `python -m unittest`, `pytest`, `npm test`) when in safe/sandboxed environments, or test program I/O against `workflow_test_cases`.

### Step 4: Fix Evaluation Storage & Organizer Scoring Integration
1. In [`backend/app/main.py`](file:///c:/Users/admin/OneDrive/Desktop/EDI/backend/app/main.py#L877-L901):
   - Update `create_workflow_evaluation`: Instead of a blank insert that zeroes out automated scores, do an `UPDATE` on the existing `workflow_evaluations` row, adding manual judge scores (`innovation`, `impact`, `feasibility`, `presentation`, etc.) to the existing `functionality_weighted` and `code_quality_weighted`.
   - Calculate total score as: $\text{Total} = \text{Automated (45)} + \text{Judged (55)}$.

### Step 5: Frontend Integration & Private Report Protection
1. In [`SubmitProject.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/SubmitProject.jsx):
   - Add tab selector: "Upload ZIP" / "GitHub Repository".
   - Submit `github_url` form field when GitHub is selected.
2. In [`EvaluationReport.jsx`](file:///c:/Users/admin/OneDrive/Desktop/EDI/frontend/src/pages/EvaluationReport.jsx):
   - Display GitHub URL and commit/source info if submitted via GitHub.
   - Hide `private_notes` unless logged-in user is `ORGANIZER`.

---

## F. Commands Needed to Run & Test the Application

### 1. Database & Migrations
```powershell
# In MySQL shell or CLI
mysql -u root -p devcollab < database/mysql_schema.sql
mysql -u root -p devcollab < database/workflow_migration.sql
mysql -u root -p devcollab < database/evaluation_workflow_migration.sql
mysql -u root -p devcollab < database/workflow_test_cases_seed.sql
```

### 2. Compile C++ Evaluator
```powershell
cd cpp-evaluator
g++ -std=c++17 -Wall -Wextra src/main.cpp -o evaluator.exe
cd ..
```

### 3. Run Backend
```powershell
# Ensure environment variables or run start_backend.bat
.\start_backend.bat
# Or manually with Python:
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### 4. Run Frontend
```powershell
cd frontend
npm install
npm run dev
# Accessible at http://localhost:5173
```

---

## G. Risks to Existing Features & How to Avoid Regressions

| Risk | Affected Feature | Prevention Strategy |
| :--- | :--- | :--- |
| **Breaking Existing Submissions** | Student ZIP upload flow | Keep `file: UploadFile = File(None)` optional and support both multipart file and JSON/form `github_url`. Do not alter the ZIP extraction pipeline. |
| **Breaking Working Authentication** | Login, Registration, JWT | Do not touch `backend/app/main.py` auth routes (`/api/auth/*`), JWT validation, or password hashing. |
| **Breaking Hackathon Creation** | Organizer workflow | Maintain all existing fields and validation on `POST /api/hackathons`. |
| **Database Constraint Violations** | `workflow_evaluations` foreign keys | Use `ON DUPLICATE KEY UPDATE` or check existing record ID before modifying evaluation rows. Do not drop existing tables. |
| **Uvicorn Reload Loops during Evaluation** | Evaluation subprocess | Always use `%TEMP%/devcollab_eval_workspace` for clones and extractions so `uvicorn --reload` does not watch evaluation temp files. |
| **Windows Subprocess Blocking / Hangs** | API responsiveness | Enforce `timeout=30` and `CREATE_NO_WINDOW` on all subprocess invocations (`git clone`, `evaluator.exe`). |
