-- Reviewers of the native speaker review portal (docs/specs/review-portal.md
-- section 1.2).

-- One row for each role ID that the API ever gave. No command deletes a row, so
-- a role ID never goes to another person (ADR-0016 section 3, rule 3).
CREATE TABLE reviewer_profiles (
    role_id text PRIMARY KEY
        CHECK (role_id ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(role_id) <= 32),
    -- Null after the account is deleted.
    user_id uuid UNIQUE REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Each acceptance of the reviewer terms. Append-only.
CREATE TABLE reviewer_terms_acceptances (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    terms_version text NOT NULL CHECK (terms_version ~ '^[a-z0-9-]{1,64}$'),
    accepted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, terms_version)
);

-- The security log takes the 3 role changes (section 9.1).
ALTER TABLE security_events
    DROP CONSTRAINT security_events_event_check,
    ADD CONSTRAINT security_events_event_check CHECK (event IN (
        'sign_up',
        'sign_in',
        'sign_in_failed',
        'sign_out',
        'recovery_code_used',
        'recovery_codes_renewed',
        'step_up_failed',
        'email_change_requested',
        'email_verified',
        'password_reset',
        'rate_limited',
        'invite_created',
        'reviewer_granted',
        'reviewer_rebound',
        'reviewer_revoked'
    ));
