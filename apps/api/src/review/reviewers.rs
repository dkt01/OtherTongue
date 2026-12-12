//! Reviewer profiles: the admin commands give and remove the `reviewer` role
//! (`docs/specs/review-portal.md` sections 1.2 and 9.2). No HTTP route does.
//!
//! A profile maps one account to one role ID. Nothing deletes a profile, so a
//! role ID never goes to another account. A rebind gives a role ID with no
//! account to a new account of the same person.

use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::auth::role::Role;
use crate::auth::security_log::{self, Event};
use crate::auth::{username, users};

/// Longest role ID (ADR-0008 section 11, rule 1).
const MAX_ROLE_ID: usize = 32;
/// `undefined_table` of PostgreSQL.
const UNDEFINED_TABLE: &str = "42P01";

/// The public ID of a reviewer, for example `ns-1`. It is not personal data.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RoleId(String);

impl RoleId {
    /// Lowercase letters and digits in parts joined by `-`. It starts with a
    /// letter and has at most 32 characters. The `CHECK` of the table is the
    /// same rule.
    pub fn parse(input: &str) -> Option<Self> {
        let part = |part: &str| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        };
        let valid = input.len() <= MAX_ROLE_ID
            && input.starts_with(|c: char| c.is_ascii_lowercase())
            && input.split('-').all(part);
        valid.then(|| Self(input.to_owned()))
    }

    /// The text of the ID.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// What a command changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Change {
    /// The account has the role now.
    Granted,
    /// The role ID and the role went to the new account.
    Rebound,
    /// The account lost the role.
    Revoked,
    /// The database already was as the command asks. No event is recorded.
    Unchanged,
}

/// Why a command changed nothing and failed. No message names an account.
#[derive(Debug, thiserror::Error)]
pub enum ReviewerError {
    /// No account has the name.
    #[error("no account has this username")]
    UnknownUser,
    /// The profile of the role ID has another account.
    #[error("the role ID belongs to another account")]
    RoleIdTaken,
    /// The account of the profile was deleted.
    #[error(
        "the account of this role ID was deleted. To give the role ID to a new account of the same person, check that it is the same person, then add --rebind"
    )]
    RoleIdWithoutAccount,
    /// The account has a profile with another role ID.
    #[error("the account already has another role ID")]
    OtherRoleId,
    /// A rebind needs a role ID whose account was deleted.
    #[error("--rebind needs a role ID whose account was deleted, and this is not one")]
    NothingToRebind,
    /// The migrations have not run on this database.
    #[error(
        "the database has no table for reviewers. Start the API once, so that it applies the migrations. Then run this command again."
    )]
    NoTable,
    /// The database failed. The text does not quote the values of a row.
    #[error("the database failed: {0}")]
    Database(#[source] sqlx::Error),
}

impl From<sqlx::Error> for ReviewerError {
    fn from(error: sqlx::Error) -> Self {
        let db = error.as_database_error();
        if db.and_then(|db| db.code()).as_deref() == Some(UNDEFINED_TABLE) {
            Self::NoTable
        // Another grant of the same new role ID committed first.
        } else if db.and_then(|db| db.constraint()) == Some("reviewer_profiles_pkey") {
            Self::RoleIdTaken
        } else {
            Self::Database(error)
        }
    }
}

/// Find the account of `name` and lock its row, so two commands for one account
/// run one after the other.
async fn lock_account(
    tx: &mut Transaction<'_, Postgres>,
    name: &str,
) -> Result<Uuid, ReviewerError> {
    let canonical = username::canonical(name).ok_or(ReviewerError::UnknownUser)?;
    let user_id = users::id_by_username(&mut **tx, &canonical)
        .await?
        .ok_or(ReviewerError::UnknownUser)?;
    users::lock(tx, user_id).await?;
    Ok(user_id)
}

/// Add the `reviewer` role. `false` when the account has it already.
async fn add_role(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
) -> Result<bool, ReviewerError> {
    let added = sqlx::query!(
        "INSERT INTO user_roles (user_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        user_id,
        Role::Reviewer.name(),
    )
    .execute(&mut **tx)
    .await?;
    Ok(added.rows_affected() == 1)
}

/// Give the account of `name` the role ID and the `reviewer` role, in one
/// transaction with the security event. With `rebind`, the role ID must have a
/// profile with no account, and the account no profile.
pub async fn grant(
    pool: &PgPool,
    name: &str,
    role_id: &RoleId,
    rebind: bool,
) -> Result<Change, ReviewerError> {
    let mut tx = pool.begin().await?;
    let user_id = lock_account(&mut tx, name).await?;
    // `None`: no profile. `Some(None)`: a profile with no account.
    let owner = sqlx::query_scalar!(
        "SELECT user_id FROM reviewer_profiles WHERE role_id = $1 FOR UPDATE",
        role_id.as_str(),
    )
    .fetch_optional(&mut *tx)
    .await?;
    let own_role_id = sqlx::query_scalar!(
        "SELECT role_id FROM reviewer_profiles WHERE user_id = $1",
        user_id,
    )
    .fetch_optional(&mut *tx)
    .await?;

    let (change, event) = if rebind {
        if owner != Some(None) || own_role_id.is_some() {
            return Err(ReviewerError::NothingToRebind);
        }
        sqlx::query!(
            "UPDATE reviewer_profiles SET user_id = $2 WHERE role_id = $1",
            role_id.as_str(),
            user_id,
        )
        .execute(&mut *tx)
        .await?;
        add_role(&mut tx, user_id).await?;
        (Change::Rebound, Event::ReviewerRebound)
    } else {
        match owner {
            Some(Some(owner)) if owner == user_id => {
                // A grant after a revoke, or a repeat.
                if !add_role(&mut tx, user_id).await? {
                    return Ok(Change::Unchanged);
                }
            }
            Some(Some(_)) => return Err(ReviewerError::RoleIdTaken),
            Some(None) => return Err(ReviewerError::RoleIdWithoutAccount),
            None if own_role_id.is_some() => return Err(ReviewerError::OtherRoleId),
            None => {
                sqlx::query!(
                    "INSERT INTO reviewer_profiles (role_id, user_id) VALUES ($1, $2)",
                    role_id.as_str(),
                    user_id,
                )
                .execute(&mut *tx)
                .await?;
                add_role(&mut tx, user_id).await?;
            }
        }
        (Change::Granted, Event::ReviewerGranted)
    };
    security_log::commit_with_event(tx, event, Some(user_id)).await?;
    Ok(change)
}

/// Remove the `reviewer` role of the account of `name` and keep its profile.
pub async fn revoke(pool: &PgPool, name: &str) -> Result<Change, ReviewerError> {
    let mut tx = pool.begin().await?;
    let user_id = lock_account(&mut tx, name).await?;
    let removed = sqlx::query!(
        "DELETE FROM user_roles WHERE user_id = $1 AND role = $2",
        user_id,
        Role::Reviewer.name(),
    )
    .execute(&mut *tx)
    .await?;
    if removed.rows_affected() == 0 {
        return Ok(Change::Unchanged);
    }
    security_log::commit_with_event(tx, Event::ReviewerRevoked, Some(user_id)).await?;
    Ok(Change::Revoked)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::users::tests::add;

    fn id(text: &str) -> RoleId {
        RoleId::parse(text).unwrap()
    }

    /// The role ID and the account of each profile.
    async fn profiles(pool: &PgPool) -> Vec<(String, Option<Uuid>)> {
        sqlx::query!("SELECT role_id, user_id FROM reviewer_profiles ORDER BY role_id")
            .fetch_all(pool)
            .await
            .unwrap()
            .into_iter()
            .map(|row| (row.role_id, row.user_id))
            .collect()
    }

    async fn reviewers(pool: &PgPool) -> Vec<Uuid> {
        sqlx::query_scalar!("SELECT user_id FROM user_roles WHERE role = 'reviewer'")
            .fetch_all(pool)
            .await
            .unwrap()
    }

    async fn events(pool: &PgPool) -> Vec<(String, Option<Uuid>)> {
        sqlx::query!("SELECT event, user_id FROM security_events ORDER BY id")
            .fetch_all(pool)
            .await
            .unwrap()
            .into_iter()
            .map(|row| (row.event, row.user_id))
            .collect()
    }

    async fn delete(pool: &PgPool, user_id: Uuid) {
        sqlx::query!("DELETE FROM users WHERE id = $1", user_id)
            .execute(pool)
            .await
            .unwrap();
    }

    fn event(name: &str, user_id: Uuid) -> (String, Option<Uuid>) {
        (name.to_owned(), Some(user_id))
    }

    #[test]
    fn a_role_id_follows_the_pattern() {
        let longest = "a".repeat(32);
        for good in ["ns-1", "a", "reviewer", "a1-2-b", &longest] {
            assert!(RoleId::parse(good).is_some(), "{good}");
        }
        let long = "a".repeat(33);
        for bad in [
            "", "1ns", "-ns", "ns-", "ns--1", "NS-1", "ns_1", "ns 1", "ns-1\n", "ns.1", "న", &long,
        ] {
            assert_eq!(RoleId::parse(bad), None, "{bad:?}");
        }
    }

    /// The Rust rule and the `CHECK` of the table agree.
    #[sqlx::test]
    async fn the_table_refuses_what_the_parser_refuses(pool: PgPool) {
        let long = "a".repeat(33);
        for bad in ["", "1ns", "ns-", "ns--1", "NS-1", "ns_1", "ns-1\n", &long] {
            let error = sqlx::query!("INSERT INTO reviewer_profiles (role_id) VALUES ($1)", bad)
                .execute(&pool)
                .await
                .unwrap_err();
            let db = error.as_database_error().unwrap();
            assert!(db.is_check_violation(), "{bad:?}: {error}");
        }
    }

    #[sqlx::test]
    async fn a_grant_adds_the_role_and_the_profile_once(pool: PgPool) {
        let ravi = add(&pool, "Ravi").await.unwrap();
        // The command finds the account by the canonical form.
        let change = grant(&pool, " RAVI ", &id("ns-1"), false).await.unwrap();
        assert_eq!(change, Change::Granted);
        let repeat = grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        assert_eq!(repeat, Change::Unchanged);

        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), Some(ravi))]);
        assert_eq!(reviewers(&pool).await, [ravi]);
        assert_eq!(events(&pool).await, [event("reviewer_granted", ravi)]);
    }

    #[sqlx::test]
    async fn a_revoke_removes_the_role_and_keeps_the_profile(pool: PgPool) {
        let ravi = add(&pool, "ravi").await.unwrap();
        // Nothing to remove yet.
        assert_eq!(revoke(&pool, "ravi").await.unwrap(), Change::Unchanged);
        grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();

        assert_eq!(revoke(&pool, "ravi").await.unwrap(), Change::Revoked);
        assert_eq!(revoke(&pool, "ravi").await.unwrap(), Change::Unchanged);
        assert_eq!(reviewers(&pool).await, Vec::<Uuid>::new());
        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), Some(ravi))]);

        // A grant after a revoke gives the role again.
        let again = grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        assert_eq!(again, Change::Granted);
        assert_eq!(reviewers(&pool).await, [ravi]);
        assert_eq!(
            events(&pool).await,
            [
                event("reviewer_granted", ravi),
                event("reviewer_revoked", ravi),
                event("reviewer_granted", ravi),
            ]
        );
    }

    #[sqlx::test]
    async fn a_role_id_of_another_account_is_refused_also_after_a_revoke(pool: PgPool) {
        let ravi = add(&pool, "ravi").await.unwrap();
        add(&pool, "asha").await.unwrap();
        grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        for revoked in [false, true] {
            if revoked {
                revoke(&pool, "ravi").await.unwrap();
            }
            let error = grant(&pool, "asha", &id("ns-1"), false).await.unwrap_err();
            assert!(matches!(error, ReviewerError::RoleIdTaken), "{error}");
            let error = grant(&pool, "asha", &id("ns-1"), true).await.unwrap_err();
            assert!(matches!(error, ReviewerError::NothingToRebind), "{error}");
        }
        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), Some(ravi))]);
        assert_eq!(reviewers(&pool).await, Vec::<Uuid>::new());
    }

    #[sqlx::test]
    async fn an_account_has_one_role_id(pool: PgPool) {
        let ravi = add(&pool, "ravi").await.unwrap();
        grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        let error = grant(&pool, "ravi", &id("ns-2"), false).await.unwrap_err();
        assert!(matches!(error, ReviewerError::OtherRoleId), "{error}");
        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), Some(ravi))]);
        assert_eq!(events(&pool).await, [event("reviewer_granted", ravi)]);
    }

    #[sqlx::test]
    async fn the_role_id_of_a_deleted_account_needs_a_rebind(pool: PgPool) {
        let old = add(&pool, "ravi").await.unwrap();
        grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        delete(&pool, old).await;
        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), None)]);

        let new = add(&pool, "ravi2").await.unwrap();
        let error = grant(&pool, "ravi2", &id("ns-1"), false).await.unwrap_err();
        assert!(
            matches!(error, ReviewerError::RoleIdWithoutAccount),
            "{error}"
        );
        assert!(error.to_string().contains("--rebind"), "{error}");
        assert_eq!(reviewers(&pool).await, Vec::<Uuid>::new());

        let change = grant(&pool, "ravi2", &id("ns-1"), true).await.unwrap();
        assert_eq!(change, Change::Rebound);
        assert_eq!(profiles(&pool).await, [("ns-1".to_owned(), Some(new))]);
        assert_eq!(reviewers(&pool).await, [new]);
        assert_eq!(
            events(&pool).await.last(),
            Some(&event("reviewer_rebound", new))
        );
    }

    #[sqlx::test]
    async fn a_rebind_needs_a_free_role_id_and_an_account_with_no_profile(pool: PgPool) {
        add(&pool, "ravi").await.unwrap();
        // No profile has the role ID.
        let error = grant(&pool, "ravi", &id("ns-1"), true).await.unwrap_err();
        assert!(matches!(error, ReviewerError::NothingToRebind), "{error}");

        // The account has a profile already.
        grant(&pool, "ravi", &id("ns-1"), false).await.unwrap();
        sqlx::query!("INSERT INTO reviewer_profiles (role_id) VALUES ('ns-2')")
            .execute(&pool)
            .await
            .unwrap();
        let error = grant(&pool, "ravi", &id("ns-2"), true).await.unwrap_err();
        assert!(matches!(error, ReviewerError::NothingToRebind), "{error}");
    }

    #[sqlx::test]
    async fn an_unknown_account_is_refused(pool: PgPool) {
        let long = "a".repeat(300);
        for name in ["ravi", "", &long] {
            let error = grant(&pool, name, &id("ns-1"), false).await.unwrap_err();
            assert!(matches!(error, ReviewerError::UnknownUser), "{error}");
            let error = revoke(&pool, name).await.unwrap_err();
            assert!(matches!(error, ReviewerError::UnknownUser), "{error}");
        }
        assert_eq!(profiles(&pool).await, []);
        assert_eq!(events(&pool).await, []);
    }

    #[sqlx::test]
    async fn a_grant_that_cannot_store_the_event_changes_nothing(pool: PgPool) {
        add(&pool, "ravi").await.unwrap();
        sqlx::query!("ALTER TABLE security_events ADD CONSTRAINT no_new_rows CHECK (false)")
            .execute(&pool)
            .await
            .unwrap();
        let error = grant(&pool, "ravi", &id("ns-1"), false).await.unwrap_err();
        assert!(matches!(error, ReviewerError::Database(_)), "{error}");
        assert_eq!(profiles(&pool).await, []);
        assert_eq!(reviewers(&pool).await, Vec::<Uuid>::new());
    }

    #[sqlx::test]
    async fn two_grants_of_one_new_role_id_give_it_to_one_account(pool: PgPool) {
        add(&pool, "ravi").await.unwrap();
        add(&pool, "asha").await.unwrap();
        let role_id = id("ns-1");
        let (first, second) = tokio::join!(
            grant(&pool, "ravi", &role_id, false),
            grant(&pool, "asha", &role_id, false),
        );
        let results = [first, second];
        assert_eq!(results.iter().filter(|r| r.is_ok()).count(), 1);
        assert!(
            results
                .iter()
                .any(|r| matches!(r, Err(ReviewerError::RoleIdTaken)))
        );
        assert_eq!(reviewers(&pool).await.len(), 1);
    }

    #[sqlx::test(migrations = false)]
    async fn a_database_without_the_tables_says_what_to_do(pool: PgPool) {
        let error = grant(&pool, "ravi", &id("ns-1"), false).await.unwrap_err();
        assert!(matches!(error, ReviewerError::NoTable), "{error}");
        assert!(error.to_string().contains("Start the API once"));
    }
}
