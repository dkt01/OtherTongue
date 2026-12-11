-- Accounts, roles and invite codes (docs/specs/auth.md section 4.1).

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username_display text NOT NULL,
    username_canonical text NOT NULL UNIQUE,
    username_skeleton text NOT NULL UNIQUE,
    -- The verified address, lowercase.
    email text UNIQUE,
    email_verified_at timestamptz,
    -- An address that waits for verification.
    pending_email text,
    -- PHC string. Null for passkey-only accounts later.
    password_hash text,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_sign_in_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((email IS NULL) = (email_verified_at IS NULL))
);

CREATE TABLE roles (
    name text PRIMARY KEY
);

INSERT INTO roles (name) VALUES ('student'), ('teacher'), ('admin');

CREATE TABLE user_roles (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role text NOT NULL REFERENCES roles (name),
    PRIMARY KEY (user_id, role)
);

CREATE TABLE invites (
    -- SHA-256 of the code. The code itself is never stored.
    code_hash bytea PRIMARY KEY CHECK (octet_length(code_hash) = 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    used_by uuid REFERENCES users (id) ON DELETE SET NULL,
    CHECK (used_by IS NULL OR used_at IS NOT NULL)
);
