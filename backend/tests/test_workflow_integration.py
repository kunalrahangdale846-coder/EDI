"""
DevCollab Pro - Workflow Integration & Access Control Regression Test Suite
Tests:
1. Strict cross-team authorization (Report, Logs, Artifact, Re-evaluation)
2. Private notes protection for students vs. organizers
3. Asynchronous evaluation cancellation lifecycle
4. Real artifact connection and pinned commit SHA recording
5. Comparative ranking generation (TOPSIS vs WSM) under single vs multiple team submissions
6. Algorithm preconditions and transparency disclosures
7. Secret and token redaction across logs and reports
"""

import json
import zipfile
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.main import app, make_token
from app.database import execute, fetch_one


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def test_setup():
    """
    Sets up a full realistic database scenario:
    - 1 Organizer (user_id = 1001)
    - Hackathon (hackathon_id = 99) owned by Organizer
    - Problem Statement (problem_statement_id = 999)
    - Team A (team_id = 101) with Student A (user_id = 2001)
    - Team B (team_id = 102) with Student B (user_id = 2002)
    - Submissions for Team A and Team B
    """
    # Create or update users
    execute(
        """INSERT INTO users (user_id, email, password_hash, name, role)
           VALUES (1001, 'org_owner@devcollab.com', 'dummy_hash', 'Organizer Owner', 'ORGANIZER'),
                  (2001, 'student_a@devcollab.com', 'dummy_hash', 'Student Alice', 'PARTICIPANT'),
                  (2002, 'student_b@devcollab.com', 'dummy_hash', 'Student Bob', 'PARTICIPANT'),
                  (2003, 'student_c@devcollab.com', 'dummy_hash', 'Student Charlie', 'PARTICIPANT')
           ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role)"""
    )

    # Create Hackathon
    execute(
        """INSERT INTO hackathons (id, contest_id, name, organizer_id, status, start_date, end_date, registration_deadline, leaderboard_published, created_at)
           VALUES (99, 'HACK-TEST-99', 'Integration Hackathon', 1001, 'PUBLISHED', NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY), TRUE, NOW())
           ON DUPLICATE KEY UPDATE organizer_id=1001, leaderboard_published=TRUE, status='PUBLISHED'"""
    )

    # Create Problem Statement
    execute(
        """INSERT INTO problem_statements (id, hackathon_id, problem_id, title, description)
           VALUES (999, 99, 'PROB-999', 'Algorithm Design Problem', 'Design a scalable service.')
           ON DUPLICATE KEY UPDATE title=VALUES(title)"""
    )

    # Create Teams
    execute(
        """INSERT INTO workflow_teams (id, hackathon_id, team_id, team_name, created_by)
           VALUES (101, 99, 'TEAM-ALPHA', 'Team Alpha', 2001),
                  (102, 99, 'TEAM-BETA', 'Team Beta', 2002)
           ON DUPLICATE KEY UPDATE team_name=VALUES(team_name)"""
    )

    # Assign team members
    execute(
        """INSERT INTO workflow_team_members (team_id, student_id, role)
           VALUES (101, 2001, 'TEAM_LEADER'),
                  (102, 2002, 'TEAM_LEADER')
           ON DUPLICATE KEY UPDATE role=VALUES(role)"""
    )

    # Create Submissions
    sub_a = execute(
        """INSERT INTO workflow_submissions
           (id, submission_id, hackathon_id, problem_statement_id, team_id, submitted_by, file_name, file_path, submission_status, submitted_at, updated_at, evaluation_logs)
           VALUES (9001, 'SUB-099-ALPHA001', 99, 999, 101, 2001, 'alpha.zip', 'uploads/alpha.zip', 'COMPLETED', NOW(), NOW(),
                   'Running checks with token ghp_Secr3tToken1234567890abcdef. Lifecycle transition -> COMPLETED')
           ON DUPLICATE KEY UPDATE submission_status='COMPLETED', evaluation_logs=VALUES(evaluation_logs)"""
    )

    sub_b = execute(
        """INSERT INTO workflow_submissions
           (id, submission_id, hackathon_id, problem_statement_id, team_id, submitted_by, repository_url, commit_sha, submission_status, submitted_at, updated_at)
           VALUES (9002, 'SUB-099-BETA0002', 99, 999, 102, 2002, 'https://github.com/beta/project', 'c0ffee1234567890', 'COMPLETED', NOW(), NOW())
           ON DUPLICATE KEY UPDATE submission_status='COMPLETED'"""
    )

    # Evaluations with 7-criteria details_json
    eval_a_details = json.dumps({
        "total_score": 88.5,
        "criteria": {
            "functional_correctness": {"normalized_score": 0.90, "awarded_points": 31.5, "max_points": 35.0},
            "build_execution": {"normalized_score": 1.0, "awarded_points": 15.0, "max_points": 15.0},
            "reliability_testing": {"normalized_score": 0.80, "awarded_points": 12.0, "max_points": 15.0},
            "performance_resource": {"normalized_score": 0.80, "awarded_points": 8.0, "max_points": 10.0},
            "security_checks": {"normalized_score": 0.90, "awarded_points": 9.0, "max_points": 10.0},
            "code_quality_maintainability": {"normalized_score": 0.80, "awarded_points": 8.0, "max_points": 10.0},
            "documentation_setup": {"normalized_score": 1.0, "awarded_points": 5.0, "max_points": 5.0},
        }
    })

    eval_b_details = json.dumps({
        "total_score": 72.0,
        "criteria": {
            "functional_correctness": {"normalized_score": 0.70, "awarded_points": 24.5, "max_points": 35.0},
            "build_execution": {"normalized_score": 0.80, "awarded_points": 12.0, "max_points": 15.0},
            "reliability_testing": {"normalized_score": 0.60, "awarded_points": 9.0, "max_points": 15.0},
            "performance_resource": {"normalized_score": 0.70, "awarded_points": 7.0, "max_points": 10.0},
            "security_checks": {"normalized_score": 0.80, "awarded_points": 8.0, "max_points": 10.0},
            "code_quality_maintainability": {"normalized_score": 0.75, "awarded_points": 7.5, "max_points": 10.0},
            "documentation_setup": {"normalized_score": 0.80, "awarded_points": 4.0, "max_points": 5.0},
        }
    })

    execute(
        """INSERT INTO workflow_evaluations
           (id, submission_id, evaluator_id, functionality_raw, functionality_weighted, code_quality_raw, code_quality_weighted, total_score, feedback, private_notes, details_json, evaluated_at)
           VALUES (8001, 9001, 1001, 90.0, 31.5, 80.0, 8.0, 88.5, 'Alpha is solid.', 'CONFIDENTIAL: Candidate for first place prize.', :details_a, NOW()),
                  (8002, 9002, 1001, 70.0, 24.5, 75.0, 7.5, 72.0, 'Beta has good build.', 'CONFIDENTIAL: Second place finish.', :details_b, NOW())
           ON DUPLICATE KEY UPDATE total_score=VALUES(total_score), details_json=VALUES(details_json)""",
        {"details_a": eval_a_details, "details_b": eval_b_details}
    )

    return {
        "organizer_token": make_token({"user_id": 1001, "role": "ORGANIZER"}),
        "student_a_token": make_token({"user_id": 2001, "role": "PARTICIPANT"}),
        "student_b_token": make_token({"user_id": 2002, "role": "PARTICIPANT"}),
        "student_c_token": make_token({"user_id": 2003, "role": "PARTICIPANT"}),  # Unrelated student
    }


# ─────────────────────────────────────────────────────────────────────────────
# 1. ACCESS CONTROL & PRIVACY ENFORCEMENT
# ─────────────────────────────────────────────────────────────────────────────

def test_cross_team_report_access_forbidden(client, test_setup):
    """Student B must be forbidden from accessing Team Alpha's report."""
    headers_b = {"Authorization": f"Bearer {test_setup['student_b_token']}"}
    res = client.get("/api/workflow-submissions/9001/report", headers=headers_b)
    assert res.status_code == 403
    assert "permission" in res.json()["detail"].lower()


def test_cross_team_logs_access_forbidden(client, test_setup):
    """Unrelated Student C must be forbidden from inspecting Team Alpha's logs."""
    headers_c = {"Authorization": f"Bearer {test_setup['student_c_token']}"}
    res = client.get("/api/workflow-submissions/9001/logs", headers=headers_c)
    assert res.status_code == 403


def test_cross_team_re_evaluate_forbidden(client, test_setup):
    """Student B cannot trigger re-evaluation on Team Alpha's submission."""
    headers_b = {"Authorization": f"Bearer {test_setup['student_b_token']}"}
    res = client.post("/api/submissions/9001/re-evaluate", headers=headers_b)
    assert res.status_code == 403


def test_authorized_student_access_allowed_and_private_notes_stripped(client, test_setup):
    """Student Alice can access Team Alpha's report, but private judge notes must be stripped."""
    headers_a = {"Authorization": f"Bearer {test_setup['student_a_token']}"}
    res = client.get("/api/workflow-submissions/9001/report", headers=headers_a)
    assert res.status_code == 200
    body = res.json()
    assert body["submission"]["submission_id"] == "SUB-099-ALPHA001"
    assert "evaluation" in body
    # Strict privacy: private_notes must NOT be exposed to students
    assert "private_notes" not in body["evaluation"]


def test_authorized_organizer_access_includes_private_notes(client, test_setup):
    """The hackathon organizer has full access including confidential private notes."""
    headers_org = {"Authorization": f"Bearer {test_setup['organizer_token']}"}
    res = client.get("/api/workflow-submissions/9001/report", headers=headers_org)
    assert res.status_code == 200
    body = res.json()
    assert body["evaluation"]["private_notes"] == "CONFIDENTIAL: Candidate for first place prize."


# ─────────────────────────────────────────────────────────────────────────────
# 2. LOG SANITIZATION & ARTIFACT METADATA
# ─────────────────────────────────────────────────────────────────────────────

def test_logs_redact_personal_access_tokens(client, test_setup):
    """Logs must redact GitHub Personal Access Tokens and passwords."""
    headers_a = {"Authorization": f"Bearer {test_setup['student_a_token']}"}
    res = client.get("/api/workflow-submissions/9001/logs", headers=headers_a)
    assert res.status_code == 200
    logs_content = res.json()["logs"]
    # Token ghp_Secr3tToken1234567890abcdef must be redacted to [REDACTED_SECRET] or masked
    assert "ghp_Secr3tToken" not in logs_content
    assert "[REDACTED_TOKEN]" in logs_content or "[REDACTED_SECRET]" in logs_content or "***" in logs_content


def test_github_submission_records_pinned_revision(client, test_setup):
    """GitHub submissions must report their pinned commit SHA."""
    headers_b = {"Authorization": f"Bearer {test_setup['student_b_token']}"}
    res = client.get("/api/workflow-submissions/9002/report", headers=headers_b)
    assert res.status_code == 200
    sub = res.json()["submission"]
    assert sub["repository_url"] == "https://github.com/beta/project"
    assert sub["commit_sha"] == "c0ffee1234567890"


# ─────────────────────────────────────────────────────────────────────────────
# 3. COMPARATIVE RANKING & ALGORITHM PRECONDITIONS
# ─────────────────────────────────────────────────────────────────────────────

def test_comparative_ranking_calculated_when_multiple_submissions(client, test_setup):
    """
    When multiple submissions exist in the hackathon, TOPSIS and WSM comparative ranking
    must be computed with rank positions and Kendall's Tau.
    """
    headers_a = {"Authorization": f"Bearer {test_setup['student_a_token']}"}
    res = client.get("/api/workflow-submissions/9001/report", headers=headers_a)
    assert res.status_code == 200
    comp = res.json()["comparative_ranking"]
    assert comp["status"] == "AVAILABLE"
    assert comp["total_comparable_teams"] >= 2
    assert comp["topsis_rank"] == 1  # Team Alpha had higher scores
    assert comp["wsm_rank"] == 1
    assert comp["kendalls_tau"] is not None


def test_algorithm_preconditions_disclosure(client, test_setup):
    """The report must transparently disclose the execution status of all mathematical methods."""
    headers_a = {"Authorization": f"Bearer {test_setup['student_a_token']}"}
    res = client.get("/api/workflow-submissions/9001/report", headers=headers_a)
    assert res.status_code == 200
    preconditions = res.json()["algorithm_preconditions"]
    assert preconditions["wsm"]["status"] == "EXECUTED"
    assert preconditions["topsis"]["status"] == "EXECUTED"
    assert preconditions["ahp"]["status"] == "NOT_RUN"
    assert "pairwise" in preconditions["ahp"]["reason"].lower()
    assert preconditions["ml_predictor"]["status"] == "DISABLED"


def test_hackathon_mcda_ranking_endpoint(client, test_setup):
    """GET /api/hackathons/{id}/mcda-ranking returns hackathon-wide WSM and TOPSIS rankings."""
    headers_org = {"Authorization": f"Bearer {test_setup['organizer_token']}"}
    res = client.get("/api/hackathons/99/mcda-ranking", headers=headers_org)
    assert res.status_code == 200
    body = res.json()
    assert body["hackathon_id"] == 99
    assert body["submission_count"] >= 2
    rankings = body["rankings"]
    assert len(rankings["wsm"]) >= 2
    assert len(rankings["topsis"]) >= 2
    # Verify Alternative 9001 ranks first in both
    assert rankings["wsm"][0]["id"] == 9001
    assert rankings["topsis"][0]["id"] == 9001


def test_cancel_evaluation_lifecycle(client, test_setup):
    """An authorized member can cancel a QUEUED evaluation job."""
    # Put submission 9001 into QUEUED status
    execute("UPDATE workflow_submissions SET submission_status = 'QUEUED' WHERE id = 9001")

    headers_a = {"Authorization": f"Bearer {test_setup['student_a_token']}"}
    res = client.post("/api/submissions/9001/cancel", headers=headers_a)
    assert res.status_code == 200
    assert res.json()["status"] == "CANCELLED"

    # Verify status in database
    row = fetch_one("SELECT submission_status FROM workflow_submissions WHERE id = 9001")
    assert row["submission_status"] == "CANCELLED"


def test_existing_auth_and_hackathon_flows(client):
    """Regression test: verify user registration, login, and hackathon discovery still work."""
    import uuid
    unique_email = f"user_{uuid.uuid4().hex[:8]}@devcollab.com"
    # Registration
    reg_res = client.post("/api/auth/register", json={
        "name": "Regression Tester",
        "email": unique_email,
        "college": "EDI University",
        "password": "Password123!",
        "role": "PARTICIPANT"
    })
    assert reg_res.status_code == 201
    assert "token" in reg_res.json()

    # Login
    login_res = client.post("/api/auth/login", json={
        "email": unique_email,
        "password": "Password123!"
    })
    assert login_res.status_code == 200
    assert "token" in login_res.json()

    # Hackathon discovery
    hackathons_res = client.get("/api/hackathons")
    assert hackathons_res.status_code == 200
    assert isinstance(hackathons_res.json(), list)
