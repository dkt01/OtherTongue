-- Audio sets of the review portal (ADR-0019 section 7,
-- docs/specs/review-portal.md section 13).

-- An audio set has the batch number A<n> and the two approval bars of its batch.
ALTER TABLE review_sets
    DROP CONSTRAINT review_sets_batch_number_check,
    ADD CONSTRAINT review_sets_batch_number_check
        CHECK (batch_number ~ '^A?[1-9][0-9]{0,5}$'),
    ADD COLUMN bar_correct smallint CHECK (bar_correct BETWEEN 1 AND 5),
    ADD COLUMN bar_natural smallint CHECK (bar_natural BETWEEN 1 AND 5),
    ADD CONSTRAINT review_sets_bars_check CHECK (
        (bar_correct IS NOT NULL) = starts_with(batch_number, 'A')
        AND (bar_natural IS NOT NULL) = starts_with(batch_number, 'A')
    );

-- The clip of an audio item. No response holds the SHA-256.
CREATE TABLE review_clips (
    item_id uuid PRIMARY KEY,
    language_id text NOT NULL CHECK (language_id ~ '^[a-z]{2,3}$'),
    rendition_sha256 text NOT NULL CHECK (rendition_sha256 ~ '^[0-9a-f]{64}$'),
    extension text NOT NULL CHECK (extension IN ('webm')),
    -- The Telugu text that the voice must say.
    script text NOT NULL,
    -- A random ID of a group of alternatives, or null.
    group_id uuid,
    FOREIGN KEY (item_id, language_id) REFERENCES review_items (id, language_id)
);

ALTER TABLE review_answers
    DROP CONSTRAINT review_answers_kind_check,
    ADD CONSTRAINT review_answers_kind_check
        CHECK (kind IN ('choice', 'other', 'text', 'not_sure', 'skipped', 'audio')),
    ADD COLUMN verdict text CHECK (verdict IN ('approve', 'not_approve')),
    ADD COLUMN score_correct smallint CHECK (score_correct BETWEEN 1 AND 5),
    ADD COLUMN score_natural smallint CHECK (score_natural BETWEEN 1 AND 5),
    ADD COLUMN wrong_sound boolean,
    ADD CONSTRAINT review_answers_verdict_kind_check
        CHECK ((verdict IS NOT NULL) = (kind = 'audio')),
    ADD CONSTRAINT review_answers_audio_fields_check CHECK (
        kind = 'audio'
        OR (score_correct IS NULL AND score_natural IS NULL AND wrong_sound IS NULL)
    ),
    ADD CONSTRAINT review_answers_approve_check CHECK (
        verdict IS DISTINCT FROM 'approve'
        OR (score_correct IS NOT NULL AND score_natural IS NOT NULL AND wrong_sound IS NOT NULL)
    );
