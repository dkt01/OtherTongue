-- The event log of each user (ADR-0002, "User event log" and "Sync protocol";
-- docs/specs/sync.md).

-- The per-user sequence. The push transaction locks the row of the user, so
-- the pushes of one user run one after the other.
ALTER TABLE users ADD COLUMN event_seq bigint NOT NULL DEFAULT 0;

CREATE TABLE user_events (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- UUIDv7 from the client: the idempotency key, unique for each user.
    id uuid NOT NULL,
    server_seq bigint NOT NULL,
    device_id uuid NOT NULL,
    type text NOT NULL,
    v smallint NOT NULL,
    -- The text that the client sent, for the idempotency check.
    client_occurred_at text NOT NULL,
    -- The same time, kept inside the limits of ADR-0002 question Q1.
    occurred_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    payload jsonb NOT NULL,
    PRIMARY KEY (user_id, id),
    UNIQUE (user_id, server_seq)
);

-- The daily quota counts the events that a user sent in the last 24 hours.
CREATE INDEX user_events_received_idx ON user_events (user_id, received_at);
