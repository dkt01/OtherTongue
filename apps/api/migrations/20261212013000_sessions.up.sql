-- Server-side sessions and known devices (docs/specs/auth.md section 4.2).

CREATE TABLE sessions (
    -- SHA-256 of the session token. The token itself is never stored.
    id_hash bytea PRIMARY KEY CHECK (octet_length(id_hash) = 32),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    -- created_at + 90 days: the absolute limit.
    expires_at timestamptz NOT NULL,
    auth_method text NOT NULL CHECK (auth_method IN ('password', 'recovery_code', 'email_reset'))
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE known_devices (
    -- SHA-256 of the known-device token.
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    last_sign_in_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX known_devices_user_id_idx ON known_devices (user_id);
