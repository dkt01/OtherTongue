-- Security event log (docs/specs/auth.md sections 4.6 and 9).

CREATE TABLE security_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Null when no user is known, and after the account is deleted.
    user_id uuid REFERENCES users (id) ON DELETE SET NULL,
    -- The names of section 9, also of the routes that are not built yet.
    event text NOT NULL CHECK (event IN (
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
        'invite_created'
    )),
    -- The name of the limit that refused a request. Only for rate_limited.
    limit_name text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((limit_name IS NOT NULL) = (event = 'rate_limited'))
);

-- The cleanup deletes by age.
CREATE INDEX security_events_created_at_idx ON security_events (created_at);
-- Deletion of a user finds its rows.
CREATE INDEX security_events_user_id_idx ON security_events (user_id);
