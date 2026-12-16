-- Deletes every audio set with its assignments, answers and marks. Close and
-- export every audio set first (docs/operations.md, Database migrations).
CREATE TEMPORARY TABLE down_audio_sets ON COMMIT DROP AS
    SELECT id FROM review_sets WHERE starts_with(batch_number, 'A');

DROP TABLE review_clips;
-- The answers, comments and exported marks of an assignment go with it.
DELETE FROM review_assignments WHERE set_id IN (SELECT id FROM down_audio_sets);
DELETE FROM review_items WHERE set_id IN (SELECT id FROM down_audio_sets);
DELETE FROM review_sets WHERE id IN (SELECT id FROM down_audio_sets);

ALTER TABLE review_answers
    DROP CONSTRAINT review_answers_approve_check,
    DROP CONSTRAINT review_answers_audio_fields_check,
    DROP CONSTRAINT review_answers_verdict_kind_check,
    DROP COLUMN verdict,
    DROP COLUMN score_correct,
    DROP COLUMN score_natural,
    DROP COLUMN wrong_sound,
    DROP CONSTRAINT review_answers_kind_check,
    ADD CONSTRAINT review_answers_kind_check
        CHECK (kind IN ('choice', 'other', 'text', 'not_sure', 'skipped'));

ALTER TABLE review_sets
    DROP CONSTRAINT review_sets_bars_check,
    DROP COLUMN bar_correct,
    DROP COLUMN bar_natural,
    DROP CONSTRAINT review_sets_batch_number_check,
    ADD CONSTRAINT review_sets_batch_number_check
        CHECK (batch_number ~ '^[1-9][0-9]{0,5}$');
