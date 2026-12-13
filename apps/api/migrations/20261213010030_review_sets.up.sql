-- Review sets, answers, exports and audit events of the native speaker review
-- portal (docs/specs/review-portal.md sections 1.3 to 1.6).

-- One row for each loaded batch file. No command deletes a set.
CREATE TABLE review_sets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    language_id text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$'),
    batch text NOT NULL UNIQUE,
    batch_number text NOT NULL UNIQUE CHECK (batch_number ~ '^[1-9][0-9]{0,5}$'),
    reviewer_role_id text NOT NULL REFERENCES reviewer_profiles (role_id),
    title text NOT NULL,
    intro jsonb NOT NULL,
    source_path text NOT NULL,
    source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
    source_commit text NOT NULL CHECK (source_commit ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    -- Of the bytes that `review load` read.
    set_sha256 text NOT NULL CHECK (set_sha256 ~ '^[0-9a-f]{64}$'),
    loaded_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz,
    UNIQUE (id, language_id)
);

-- One row for each open batch row of a set.
CREATE TABLE review_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id uuid NOT NULL,
    language_id text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$'),
    row_id text NOT NULL,
    group_id text NOT NULL,
    position integer NOT NULL CHECK (position >= 1),
    -- All values of ADR-0008 Amendment 2, rule P2, also the ones that v1 does
    -- not load.
    category text NOT NULL CHECK (category IN (
        'romanization',
        'main-spelling',
        'script',
        'meaning',
        'register',
        'alt-word',
        'phrase',
        'confirm-list',
        'kin',
        'forms',
        'open-question',
        'audio',
        'vulgar'
    )),
    heading text NOT NULL,
    instructions jsonb NOT NULL,
    question jsonb NOT NULL,
    choices text[] NOT NULL,
    reason text,
    context jsonb,
    FOREIGN KEY (set_id, language_id) REFERENCES review_sets (id, language_id),
    UNIQUE (id, language_id),
    UNIQUE (set_id, row_id),
    UNIQUE (set_id, position)
);

-- A set and a reviewer. A set can have more than one.
CREATE TABLE review_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    set_id uuid NOT NULL REFERENCES review_sets (id),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role_id text NOT NULL REFERENCES reviewer_profiles (role_id),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (set_id, role_id),
    UNIQUE (id, user_id)
);
CREATE INDEX review_assignments_user_id_idx ON review_assignments (user_id);

-- The record of an export. It has no body.
CREATE TABLE review_exports (
    id uuid PRIMARY KEY,
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    answer_count integer NOT NULL,
    comment_count integer NOT NULL,
    created_at timestamptz NOT NULL,
    state text NOT NULL CHECK (state IN ('created', 'voided', 'applied')),
    applied_on date,
    voided_at timestamptz,
    CHECK ((applied_on IS NOT NULL) = (state = 'applied')),
    CHECK ((voided_at IS NOT NULL) = (state = 'voided'))
);

-- Append-only. The server insert order is `seq`.
CREATE TABLE review_answers (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- The idempotency key of the client (UUIDv7).
    client_answer_id uuid NOT NULL,
    assignment_id uuid NOT NULL,
    item_id uuid NOT NULL,
    language_id text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$'),
    kind text NOT NULL CHECK (kind IN ('choice', 'other', 'text', 'not_sure', 'skipped')),
    choice text,
    text text,
    replaces uuid,
    forked boolean NOT NULL,
    export_id uuid REFERENCES review_exports (id) DEFERRABLE INITIALLY DEFERRED,
    created_at timestamptz NOT NULL,
    UNIQUE (user_id, client_answer_id),
    -- So a row always belongs to the user of its assignment.
    FOREIGN KEY (assignment_id, user_id)
        REFERENCES review_assignments (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (item_id, language_id) REFERENCES review_items (id, language_id),
    CHECK ((choice IS NOT NULL) = (kind = 'choice')),
    -- A `choice` row has a text only for the choice `no`.
    CHECK (kind = 'choice' OR (text IS NOT NULL) = (kind IN ('other', 'text')))
);
CREATE INDEX review_answers_pair_idx ON review_answers (assignment_id, item_id, seq);
CREATE INDEX review_answers_export_id_idx ON review_answers (export_id);
CREATE INDEX review_answers_unexported_idx ON review_answers (assignment_id)
    WHERE export_id IS NULL;

-- Append-only, like the answers.
CREATE TABLE review_comments (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_comment_id uuid NOT NULL,
    assignment_id uuid NOT NULL,
    item_id uuid NOT NULL,
    language_id text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$'),
    text text NOT NULL,
    export_id uuid REFERENCES review_exports (id) DEFERRABLE INITIALLY DEFERRED,
    created_at timestamptz NOT NULL,
    UNIQUE (user_id, client_comment_id),
    FOREIGN KEY (assignment_id, user_id)
        REFERENCES review_assignments (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (item_id, language_id) REFERENCES review_items (id, language_id)
);
CREATE INDEX review_comments_pair_idx ON review_comments (assignment_id, item_id, seq);
CREATE INDEX review_comments_export_id_idx ON review_comments (export_id);

-- A pair that an export claimed. It holds no answer text.
CREATE TABLE review_exported_marks (
    assignment_id uuid NOT NULL REFERENCES review_assignments (id) ON DELETE CASCADE,
    item_id uuid NOT NULL REFERENCES review_items (id),
    -- No foreign key: the mark stays after purge deletes the export record.
    export_id uuid NOT NULL,
    PRIMARY KEY (assignment_id, item_id)
);
CREATE INDEX review_exported_marks_export_id_idx ON review_exported_marks (export_id);

-- The events of the review commands (section 9.1). No user ID and no text of an
-- answer or a comment. `review purge` deletes old rows.
CREATE TABLE review_audit_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event text NOT NULL CHECK (event IN (
        'review_set_loaded',
        'review_assigned',
        'review_set_closed',
        'review_export_created',
        'review_export_voided',
        'review_export_applied',
        'review_purged'
    )),
    export_id uuid,
    batch_number text,
    role_id text,
    row_count integer,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX review_audit_events_created_at_idx ON review_audit_events (created_at);
