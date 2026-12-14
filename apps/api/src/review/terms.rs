//! The reviewer terms (`docs/specs/review-portal.md` section 2.6).

use sqlx::PgPool;
use uuid::Uuid;

/// The version of the terms in `docs/legal/reviewer-notice.md`. A test fails
/// when the notice has another one.
pub const REVIEWER_TERMS_VERSION: &str = "reviewer-terms-2026-12-11-1";

/// Store that the user accepted `terms_version`. A repeat stores nothing, so
/// the first time stays (ADR-0016 section 4, rule 11).
pub async fn accept(pool: &PgPool, user_id: Uuid, terms_version: &str) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO reviewer_terms_acceptances (user_id, terms_version) VALUES ($1, $2)
         ON CONFLICT (user_id, terms_version) DO NOTHING",
        user_id,
        terms_version,
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// Did the user accept `terms_version`?
pub async fn accepted(
    pool: &PgPool,
    user_id: Uuid,
    terms_version: &str,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM reviewer_terms_acceptances
               WHERE user_id = $1 AND terms_version = $2) AS "accepted!""#,
        user_id,
        terms_version,
    )
    .fetch_one(pool)
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOTICE: &str = include_str!("../../../../docs/legal/reviewer-notice.md");

    #[test]
    fn the_constant_is_the_version_of_the_notice() {
        let lines: Vec<&str> = NOTICE
            .lines()
            .filter_map(|line| line.strip_prefix("- **Terms version:** `"))
            .collect();
        assert_eq!(
            lines.len(),
            1,
            "the notice needs one \"Terms version\" line"
        );
        let version = lines[0].split('`').next();
        assert_eq!(version, Some(REVIEWER_TERMS_VERSION));
    }
}
