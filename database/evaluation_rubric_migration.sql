-- Migration: Add GitHub support, evaluation lifecycle fields, and 7-criterion standards-based rubric
USE devcollab;

-- Add repository_url, commit_sha, evaluation_logs, error_message to workflow_submissions if not already present
ALTER TABLE workflow_submissions ADD COLUMN IF NOT EXISTS repository_url VARCHAR(500) NULL;
ALTER TABLE workflow_submissions ADD COLUMN IF NOT EXISTS commit_sha VARCHAR(100) NULL;
ALTER TABLE workflow_submissions ADD COLUMN IF NOT EXISTS evaluation_logs LONGTEXT NULL;
ALTER TABLE workflow_submissions ADD COLUMN IF NOT EXISTS error_message TEXT NULL;

-- Ensure workflow_evaluations has all required columns
ALTER TABLE workflow_evaluations ADD COLUMN IF NOT EXISTS code_quality_raw DECIMAL(6,2) NULL;
ALTER TABLE workflow_evaluations ADD COLUMN IF NOT EXISTS code_quality_weighted DECIMAL(6,2) NULL;
ALTER TABLE workflow_evaluations ADD COLUMN IF NOT EXISTS details_json LONGTEXT NULL;

-- Ensure hackathons has leaderboard_published_at timestamp
-- ALTER TABLE hackathons ADD COLUMN leaderboard_published_at DATETIME NULL;

-- Synchronize evaluation_criteria table to the 7-criterion research-backed rubric (100 pts total)
SET FOREIGN_KEY_CHECKS = 0;
DELETE FROM evaluation_criteria;
ALTER TABLE evaluation_criteria AUTO_INCREMENT = 1;

INSERT INTO evaluation_criteria (criterion_name, description, weight, max_score, active) VALUES
('FUNCTIONAL_CORRECTNESS', 'Functional Correctness & Feature Completion (ISO/IEC 25010:2023 §4.2.1)', 35.00, 100.00, 1),
('BUILD_EXECUTION', 'Build & Execution Hygiene and Syntax Validation (IEEE 1074-2006)', 15.00, 100.00, 1),
('RELIABILITY_TESTING', 'Reliability & Automated Testing (ISO/IEC 25010:2023 §4.2.4)', 15.00, 100.00, 1),
('PERFORMANCE_RESOURCE', 'Performance & Resource Efficiency (ISO/IEC 25010:2023 §4.2.2)', 10.00, 100.00, 1),
('SECURITY_CHECKS', 'Security & Vulnerability Analysis (OWASP ASVS v4.0.3)', 10.00, 100.00, 1),
('CODE_QUALITY_MAINTAINABILITY', 'Code Quality & Maintainability (ISO/IEC 25010:2023 §4.2.7)', 10.00, 100.00, 1),
('DOCUMENTATION_SETUP', 'Documentation & Setup Baseline (NASA SE SP-2016-6105 §5.3)', 5.00, 100.00, 1);

SET FOREIGN_KEY_CHECKS = 1;
