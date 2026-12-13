-- Recovery codes (docs/specs/auth.md section 4.3). The database keeps only the
-- SHA-256 hash of each code.

CREATE TABLE recovery_codes (
    code_hash bytea PRIMARY KEY CHECK (octet_length(code_hash) = 32),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX recovery_codes_user_id ON recovery_codes (user_id);
