//! The native speaker review portal (`docs/specs/review-portal.md`).

pub mod audit;
pub mod file;
pub mod reviewers;
pub mod sets;
pub mod terms;
pub mod text;

/// True when the database has no such table: no server has applied the
/// migrations. An admin command runs none.
fn is_missing_table(error: &sqlx::Error) -> bool {
    // `undefined_table` of PostgreSQL.
    error
        .as_database_error()
        .and_then(|db| db.code())
        .as_deref()
        == Some("42P01")
}
