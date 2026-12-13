-- This deletes the synced progress of every user. Make a backup first. A device
-- that synced keeps a cursor that is ahead of the new sequence.
DROP TABLE user_events;
ALTER TABLE users DROP COLUMN event_seq;
