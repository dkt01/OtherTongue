-- This deletes the role IDs, the terms acceptances and the security log rows of
-- the role changes. Make a backup first. Without the profiles, the API can give
-- an old role ID to another person.
DELETE FROM security_events
WHERE event IN ('reviewer_granted', 'reviewer_rebound', 'reviewer_revoked');

ALTER TABLE security_events
    DROP CONSTRAINT security_events_event_check,
    ADD CONSTRAINT security_events_event_check CHECK (event IN (
        'sign_up',
        'sign_in',
        'sign_in_failed',
        'sign_out',
        'recovery_code_used',
        'recovery_codes_renewed',
        'step_up_failed',
        'email_change_requested',
        'email_verified',
        'password_reset',
        'rate_limited',
        'invite_created'
    ));

DROP TABLE reviewer_terms_acceptances;
DROP TABLE reviewer_profiles;
