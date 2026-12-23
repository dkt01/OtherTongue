-- Problem reports (docs/specs/problem-report.md section 2). No report text is
-- stored.

-- One receipt for each create attempt of an account.
CREATE TABLE report_receipts (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    submission_id uuid NOT NULL,
    reserved_at timestamptz NOT NULL,
    state text NOT NULL CHECK (state IN ('pending', 'created', 'unavailable', 'unknown')),
    issue_number bigint CHECK (issue_number > 0),
    PRIMARY KEY (user_id, submission_id),
    CHECK ((issue_number IS NOT NULL) = (state = 'created'))
);

-- The create attempts of the whole service, for its daily limit. A row names
-- no account, so deletion of an account does not give the allowance back.
CREATE TABLE report_attempts (
    reserved_at timestamptz NOT NULL
);
