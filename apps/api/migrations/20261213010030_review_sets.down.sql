-- This deletes every review set, answer, comment, export record, exported mark
-- and review audit event. Make a backup first.
DROP TABLE review_audit_events;
DROP TABLE review_exported_marks;
DROP TABLE review_comments;
DROP TABLE review_answers;
DROP TABLE review_exports;
DROP TABLE review_assignments;
DROP TABLE review_items;
DROP TABLE review_sets;
