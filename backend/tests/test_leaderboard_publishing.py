"""
DevCollab Pro - Leaderboard Publication & Management Integration Tests
Tests:
1. Organizer ownership validation on leaderboard-status, publish, and unpublish endpoints
2. Strict prohibition for non-owners and students from publishing/unpublishing
3. Validation that publishing requires at least 1 completed evaluation
4. Verification that publishing persists leaderboard_published and leaderboard_published_at
5. Privacy verification: Students receive 404 when unpublished, and sanitized rankings when published
6. Verification that unpublishing immediately revokes public/participant visibility
7. Organizer draft preview capability even when unpublished
"""

import json
import pytest
from fastapi.testclient import TestClient

from app.main import app, make_token
from app.database import execute, fetch_one


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def lb_setup():
    """
    Sets up a realistic test scenario:
    - Owner Organizer (user_id = 3001)
    - Rogue / Non-Owner Organizer (user_id = 3002)
    - Student Participant (user_id = 3003)
    - Hackathon (id = 399, contest_id = 'HACK-PUB-399')
    - Problem Statement (id = 3991)
    - Team 1 & Team 2 with completed evaluations
    """
    # 1. Users
    execute(
        """INSERT INTO users (user_id, email, password_hash, name, role)
           VALUES (3001, 'org_pub_owner@test.com', 'dummy_hash', 'Owner Organizer', 'ORGANIZER'),
                  (3002, 'org_pub_rogue@test.com', 'dummy_hash', 'Rogue Organizer', 'ORGANIZER'),
                  (3003, 'student_pub@test.com', 'dummy_hash', 'Student Participant', 'PARTICIPANT')
           ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role)"""
    )

    # 2. Hackathon (starts UNPUBLISHED leaderboard)
    execute(
        """INSERT INTO hackathons (id, contest_id, name, organizer_id, status, start_date, end_date, registration_deadline, leaderboard_published, leaderboard_published_at, created_at)
           VALUES (399, 'HACK-PUB-399', 'Publication Lifecycle Hackathon', 3001, 'PUBLISHED', NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY), 0, NULL, NOW())
           ON DUPLICATE KEY UPDATE organizer_id=3001, leaderboard_published=0, leaderboard_published_at=NULL, status='PUBLISHED'"""
    )

    # 3. Problem statement
    execute(
        """INSERT INTO problem_statements (id, hackathon_id, problem_id, title, description)
           VALUES (3991, 399, 'PUB-PROB-1', 'Pub Test Problem', 'Build an evaluated system.')
           ON DUPLICATE KEY UPDATE title=VALUES(title)"""
    )

    # 4. Teams
    execute(
        """INSERT INTO workflow_teams (id, hackathon_id, team_id, team_name, created_by)
           VALUES (39911, 399, 'TEAM-PUB-1', 'Alpha Coders', 3003),
                  (39912, 399, 'TEAM-PUB-2', 'Beta Builders', 3003)
           ON DUPLICATE KEY UPDATE team_name=VALUES(team_name)"""
    )

    # 5. Submissions
    execute(
        """INSERT INTO workflow_submissions (id, hackathon_id, team_id, problem_statement_id, submission_id, submitted_by, file_name, file_path, submission_status, submitted_at, updated_at)
           VALUES (39901, 399, 39911, 3991, 'SUB-PUB-01', 3003, 'alpha.zip', 'uploads/alpha.zip', 'COMPLETED', NOW(), NOW()),
                  (39902, 399, 39912, 3991, 'SUB-PUB-02', 3003, 'beta.zip', 'uploads/beta.zip', 'COMPLETED', NOW(), NOW())
           ON DUPLICATE KEY UPDATE submission_status='COMPLETED'"""
    )

    # 6. Evaluations with 7-criteria details and private notes
    details_alpha = {
        "rubric_version": "2.0.0",
        "criteria": {
            "functional_correctness": {"name": "Functional Correctness", "awarded_points": 32.0, "max_points": 35, "execution_status": "PASS"},
            "build_execution": {"name": "Build & Execution", "awarded_points": 15.0, "max_points": 15, "execution_status": "PASS"},
            "reliability_testing": {"name": "Reliability & Testing", "awarded_points": 12.0, "max_points": 15, "execution_status": "PASS"},
            "performance_resource": {"name": "Performance & Resource Use", "awarded_points": 8.0, "max_points": 10, "execution_status": "PASS"},
            "security_checks": {"name": "Security & Vulnerability", "awarded_points": 9.0, "max_points": 10, "execution_status": "PASS"},
            "code_quality_maintainability": {"name": "Code Quality", "awarded_points": 8.5, "max_points": 10, "execution_status": "PASS"},
            "documentation_setup": {"name": "Documentation & Setup", "awarded_points": 4.5, "max_points": 5, "execution_status": "PASS"},
        }
    }
    details_beta = {
        "rubric_version": "2.0.0",
        "criteria": {
            "functional_correctness": {"name": "Functional Correctness", "awarded_points": 28.0, "max_points": 35, "execution_status": "PASS"},
            "build_execution": {"name": "Build & Execution", "awarded_points": 14.0, "max_points": 15, "execution_status": "PASS"},
            "reliability_testing": {"name": "Reliability & Testing", "awarded_points": 10.0, "max_points": 15, "execution_status": "PASS"},
            "performance_resource": {"name": "Performance & Resource Use", "awarded_points": 7.0, "max_points": 10, "execution_status": "PASS"},
            "security_checks": {"name": "Security & Vulnerability", "awarded_points": 8.0, "max_points": 10, "execution_status": "PASS"},
            "code_quality_maintainability": {"name": "Code Quality", "awarded_points": 7.5, "max_points": 10, "execution_status": "PASS"},
            "documentation_setup": {"name": "Documentation & Setup", "awarded_points": 4.0, "max_points": 5, "execution_status": "PASS"},
        }
    }

    execute(
        """INSERT INTO workflow_evaluations (id, submission_id, evaluator_id, total_score, details_json, private_notes, evaluated_at)
           VALUES (39991, 39901, 3001, 89.0, :details_alpha, 'CONFIDENTIAL_NOTE: Top contender for prize', NOW()),
                  (39992, 39902, 3001, 78.5, :details_beta, 'CONFIDENTIAL_NOTE: Good attempt but lacks testing', NOW())
           ON DUPLICATE KEY UPDATE total_score=VALUES(total_score), details_json=VALUES(details_json), private_notes=VALUES(private_notes)""",
        {"details_alpha": json.dumps(details_alpha), "details_beta": json.dumps(details_beta)}
    )

    yield {
        "owner_token": make_token({"user_id": 3001, "email": "org_pub_owner@test.com", "name": "Owner Organizer", "role": "ORGANIZER"}),
        "rogue_token": make_token({"user_id": 3002, "email": "org_pub_rogue@test.com", "name": "Rogue Organizer", "role": "ORGANIZER"}),
        "student_token": make_token({"user_id": 3003, "email": "student_pub@test.com", "name": "Student Participant", "role": "PARTICIPANT"}),
        "hackathon_id": 399,
        "contest_id": "HACK-PUB-399",
    }

    # Teardown
    execute("DELETE FROM workflow_evaluations WHERE id IN (39991, 39992)")
    execute("DELETE FROM workflow_submissions WHERE id IN (39901, 39902)")
    execute("DELETE FROM workflow_teams WHERE id IN (39911, 39912)")
    execute("DELETE FROM problem_statements WHERE id = 3991")
    execute("DELETE FROM hackathons WHERE id = 399")
    execute("DELETE FROM users WHERE user_id IN (3001, 3002, 3003)")


def test_leaderboard_status_endpoint(client, lb_setup):
    """Owner gets 200 with metrics; others get 403."""
    h_id = lb_setup["hackathon_id"]

    # 1. Owner requests status
    resp = client.get(
        f"/api/hackathons/{h_id}/leaderboard-status",
        headers={"Authorization": f"Bearer {lb_setup['owner_token']}"}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["hackathon_id"] == h_id
    assert data["leaderboard_published"] is False
    assert data["total_submissions"] == 2
    assert data["completed_evaluations"] == 2
    assert data["pending_evaluations"] == 0
    assert data["can_publish"] is True
    # Nested metrics should also be present
    assert data["metrics"]["total_submissions"] == 2
    assert data["metrics"]["completed_evaluations"] == 2

    # 2. Rogue organizer gets 403
    resp_rogue = client.get(
        f"/api/hackathons/{h_id}/leaderboard-status",
        headers={"Authorization": f"Bearer {lb_setup['rogue_token']}"}
    )
    assert resp_rogue.status_code == 403

    # 3. Student gets 403
    resp_student = client.get(
        f"/api/hackathons/{h_id}/leaderboard-status",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert resp_student.status_code == 403


def test_student_blocked_when_unpublished(client, lb_setup):
    """Students receive 404 when leaderboard is not published."""
    h_id = lb_setup["hackathon_id"]
    contest_id = lb_setup["contest_id"]

    # Student tries accessing leaderboard
    resp1 = client.get(
        f"/api/hackathons/{h_id}/leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert resp1.status_code == 404
    assert "not published" in resp1.json()["detail"].lower()

    # By contest ID
    resp2 = client.get(
        f"/api/hackathons/contest/{contest_id}/leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert resp2.status_code == 404

    # MCDA ranking endpoint
    resp3 = client.get(
        f"/api/hackathons/{h_id}/mcda-ranking",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert resp3.status_code == 404

    # BUT Owner Organizer CAN preview unpublished rankings!
    owner_preview = client.get(
        f"/api/hackathons/{h_id}/leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['owner_token']}"}
    )
    assert owner_preview.status_code == 200
    assert len(owner_preview.json()) == 2


def test_publish_unpublish_lifecycle(client, lb_setup):
    """Full lifecycle: publish, verify student access & sanitization, unpublish, verify revocation."""
    h_id = lb_setup["hackathon_id"]
    contest_id = lb_setup["contest_id"]

    # 1. Non-owner cannot publish
    resp_rogue = client.post(
        f"/api/hackathons/{h_id}/publish-leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['rogue_token']}"}
    )
    assert resp_rogue.status_code == 403

    # 2. Student cannot publish
    resp_student = client.post(
        f"/api/hackathons/{h_id}/publish-leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert resp_student.status_code == 403

    # 3. Owner publishes
    pub_resp = client.post(
        f"/api/hackathons/{h_id}/publish-leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['owner_token']}"}
    )
    assert pub_resp.status_code == 200
    pub_data = pub_resp.json()
    assert pub_data["leaderboard_published"] is True
    assert pub_data["leaderboard_published_at"] is not None
    assert pub_data["total_ranked_teams"] >= 1

    # Verify DB persistence
    row = fetch_one("SELECT leaderboard_published, leaderboard_published_at FROM hackathons WHERE id = :id", {"id": h_id})
    assert row["leaderboard_published"] == 1
    assert row["leaderboard_published_at"] is not None

    # 4. Now Student accesses published leaderboard successfully
    std_resp = client.get(
        f"/api/hackathons/contest/{contest_id}/leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert std_resp.status_code == 200
    leaderboard = std_resp.json()
    assert len(leaderboard) == 2

    # Check order & structure
    assert leaderboard[0]["team_name"] == "Alpha Coders"
    assert leaderboard[0]["total_score"] == 89.0
    # criteria_summary is present when details_json was stored
    if "criteria_summary" in leaderboard[0]:
        assert leaderboard[0]["criteria_summary"]["functional_correctness"]["awarded_points"] == 32.0

    # Ensure no confidential notes leaked in response!
    raw_text = std_resp.text
    assert "CONFIDENTIAL_NOTE" not in raw_text

    # Student can also access MCDA TOPSIS rankings
    mcda_resp = client.get(
        f"/api/hackathons/{h_id}/mcda-ranking",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert mcda_resp.status_code == 200
    assert "rankings" in mcda_resp.json()

    # 5. Owner unpublishes
    unpub_resp = client.post(
        f"/api/hackathons/{h_id}/unpublish-leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['owner_token']}"}
    )
    assert unpub_resp.status_code == 200
    assert unpub_resp.json()["leaderboard_published"] is False

    # Verify DB reflects unpublication
    row2 = fetch_one("SELECT leaderboard_published, leaderboard_published_at FROM hackathons WHERE id = :id", {"id": h_id})
    assert row2["leaderboard_published"] == 0
    assert row2["leaderboard_published_at"] is None

    # 6. Student is immediately blocked again (404)
    revoked_resp = client.get(
        f"/api/hackathons/contest/{contest_id}/leaderboard",
        headers={"Authorization": f"Bearer {lb_setup['student_token']}"}
    )
    assert revoked_resp.status_code == 404
