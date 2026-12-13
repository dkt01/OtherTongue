-- One-time tokens of the mailed links (docs/specs/auth.md section 4.4).

CREATE TABLE email_tokens (
    -- SHA-256 of the token. The token itself is never stored.
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
    -- The address that the link went to.
    email text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    -- created_at + 30 minutes.
    expires_at timestamptz NOT NULL
);

CREATE INDEX email_tokens_user_id_purpose_idx ON email_tokens (user_id, purpose);
