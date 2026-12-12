//! Invite codes (`docs/specs/auth.md` sections 3.4, 4.1 and 10).
//!
//! A code works once and expires. The database keeps only its SHA-256 hash.

use data_encoding::BASE32_NOPAD;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

use crate::auth::security_log::{self, Event};

/// Random bytes in a code (128 bits).
const CODE_BYTES: usize = 16;
/// Characters of a code: [`CODE_BYTES`] in base32 without padding.
const CODE_CHARS: usize = 26;
/// Largest input, in bytes. A longer input is wrong.
const MAX_INPUT_BYTES: usize = 128;
/// Characters in each group of the shown form.
const GROUP: usize = 4;
/// `undefined_table` of PostgreSQL.
const UNDEFINED_TABLE: &str = "42P01";

/// How many days a new code stays valid: 1 to 90.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ValidDays(u8);

impl ValidDays {
    /// The longest time that a code can stay valid.
    const MAX: u8 = 90;

    /// `None` when `days` is not 1 to 90.
    pub fn new(days: u8) -> Option<Self> {
        (1..=Self::MAX).contains(&days).then_some(Self(days))
    }
}

impl Default for ValidDays {
    /// 14 days (ADR-0004 section 7).
    fn default() -> Self {
        Self(14)
    }
}

/// An invite code. It is a secret, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct InviteCode(String);

impl std::fmt::Debug for InviteCode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("InviteCode(<redacted>)")
    }
}

impl InviteCode {
    /// A new code from the random generator of the operating system.
    fn generate() -> Result<Self, getrandom::Error> {
        let mut bytes = [0; CODE_BYTES];
        getrandom::fill(&mut bytes)?;
        Ok(Self(BASE32_NOPAD.encode(&bytes)))
    }

    /// Read a code that a user typed. Spaces, `-` and lowercase are accepted.
    /// `None` means a wrong code: it needs no database call.
    pub fn parse(input: &str) -> Option<Self> {
        if input.len() > MAX_INPUT_BYTES {
            return None;
        }
        let code: String = input
            .chars()
            .filter(|c| !matches!(c, ' ' | '-'))
            .map(|c| c.to_ascii_uppercase())
            .collect();
        let valid = code.len() == CODE_CHARS
            && code.bytes().all(|b| matches!(b, b'A'..=b'Z' | b'2'..=b'7'));
        valid.then_some(Self(code))
    }

    /// The form for a person: groups of 4, joined by `-`. Never log it.
    pub fn shown(&self) -> String {
        let mut shown = String::new();
        for (index, c) in self.0.chars().enumerate() {
            if index > 0 && index % GROUP == 0 {
                shown.push('-');
            }
            shown.push(c);
        }
        shown
    }

    /// What the database stores.
    fn hash(&self) -> Vec<u8> {
        Sha256::digest(self.0.as_bytes()).to_vec()
    }
}

/// A code that [`create`] made.
#[derive(Debug)]
pub struct NewInvite {
    /// The code. This is the only copy.
    pub code: InviteCode,
    /// When it expires, for a person to read, in UTC.
    pub expires_at: String,
}

/// Why no invite code was made.
#[derive(Debug, thiserror::Error)]
pub enum CreateInviteError {
    /// The migrations have not run on this database.
    #[error(
        "the database has no table for invites or for the security log. Start the API once, so that it applies the migrations. Then run this command again."
    )]
    NoTable,
    /// The operating system gave no random bytes.
    #[error("cannot make a random code: {0}")]
    Random(#[source] getrandom::Error),
    /// The database failed.
    #[error("cannot store the invite code: {0}")]
    Database(#[source] sqlx::Error),
}

/// Make a code, store its hash and record `invite_created`, in one
/// transaction.
pub async fn create(pool: &PgPool, days: ValidDays) -> Result<NewInvite, CreateInviteError> {
    let code = InviteCode::generate().map_err(CreateInviteError::Random)?;
    let mut tx = pool.begin().await.map_err(CreateInviteError::Database)?;
    // Hours, not days: a day has 23 or 25 hours when the time zone of the
    // database session changes to or from summer time.
    let expires_at = sqlx::query_scalar!(
        r#"INSERT INTO invites (code_hash, expires_at)
           VALUES ($1, now() + make_interval(hours => $2))
           RETURNING to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')
               AS "expires_at!""#,
        code.hash(),
        i32::from(days.0) * 24,
    )
    .fetch_one(&mut *tx)
    .await
    .map_err(store_error)?;
    security_log::commit_with_event(tx, Event::InviteCreated, None)
        .await
        .map_err(store_error)?;
    Ok(NewInvite { code, expires_at })
}

/// Tell a database without the migrations from another failure.
fn store_error(err: sqlx::Error) -> CreateInviteError {
    let sql_state = err.as_database_error().and_then(|db| db.code());
    if sql_state.as_deref() == Some(UNDEFINED_TABLE) {
        CreateInviteError::NoTable
    } else {
        CreateInviteError::Database(err)
    }
}

/// True when the code exists, is not used and has not expired.
///
/// This is the early check of sign-up, before the password hash. Only
/// [`redeem`] decides who gets the code.
pub async fn is_open(pool: &PgPool, code: &InviteCode) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM invites
               WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()
           ) AS "open!""#,
        code.hash(),
    )
    .fetch_one(pool)
    .await
}

/// The canonical username of the account that used the code, or `None` when
/// the code is unknown or not used.
///
/// Sign-up uses it to tell a repeat of a finished sign-up (`409`) from a wrong
/// code (`403`). The caller holds the code. The answer shows only the name of the account
/// that used it.
pub async fn used_by_username(
    pool: &PgPool,
    code: &InviteCode,
) -> Result<Option<String>, sqlx::Error> {
    sqlx::query_scalar!(
        "SELECT u.username_canonical FROM invites i JOIN users u ON u.id = i.used_by
         WHERE i.code_hash = $1",
        code.hash(),
    )
    .fetch_optional(pool)
    .await
}

/// Take the code for the account `user_id`. `false` means that the code is
/// wrong, used or expired.
///
/// Call it in the transaction that makes the account. If that transaction
/// rolls back, the code stays unused. Of two calls at the same time, the
/// second waits for the row lock of the first, then returns `false`.
pub async fn redeem(
    conn: &mut PgConnection,
    code: &InviteCode,
    user_id: Uuid,
) -> Result<bool, sqlx::Error> {
    let taken = sqlx::query!(
        "UPDATE invites SET used_at = now(), used_by = $2
         WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()",
        code.hash(),
        user_id,
    )
    .execute(conn)
    .await?;
    Ok(taken.rows_affected() == 1)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::users::tests::add;

    const SAMPLE: &str = "ABCDEFGHIJKLMNOPQRSTUVWX27";

    async fn new_code(pool: &PgPool) -> InviteCode {
        create(pool, ValidDays::default()).await.unwrap().code
    }

    async fn take(pool: &PgPool, code: &InviteCode, user_id: Uuid) -> bool {
        let mut conn = pool.acquire().await.unwrap();
        redeem(&mut conn, code, user_id).await.unwrap()
    }

    #[test]
    fn a_new_code_has_26_base32_characters_and_is_random() {
        let code = InviteCode::generate().unwrap();
        assert_eq!(InviteCode::parse(&code.0), Some(code.clone()));
        assert_ne!(code, InviteCode::generate().unwrap());
    }

    #[test]
    fn the_shown_form_has_groups_of_4() {
        let code = InviteCode::parse(SAMPLE).unwrap();
        assert_eq!(code.shown(), "ABCD-EFGH-IJKL-MNOP-QRST-UVWX-27");
        assert_eq!(InviteCode::parse(&code.shown()), Some(code));
    }

    #[test]
    fn typed_spaces_hyphens_and_lowercase_are_accepted() {
        let typed = " abcd-efgh ijkl--mnop qrst uvwx 27 ";
        assert_eq!(InviteCode::parse(typed), InviteCode::parse(SAMPLE));
    }

    #[test]
    fn a_wrong_format_is_refused() {
        let long = format!("{SAMPLE}{}", " ".repeat(103));
        assert_eq!(long.len(), 129);
        for input in [
            "",
            &SAMPLE[1..],
            &format!("{SAMPLE}A"),
            &SAMPLE.replace('A', "0"),
            &SAMPLE.replace('A', "1"),
            &SAMPLE.replace('A', "8"),
            &SAMPLE.replace('A', "="),
            &SAMPLE.replace('A', "\t"),
            // The long s is "S" in Unicode uppercase, but it is not ASCII.
            &SAMPLE.replace('S', "\u{017F}"),
            &long,
        ] {
            assert_eq!(InviteCode::parse(input), None, "{input:?}");
        }
        assert!(InviteCode::parse(&long[..128]).is_some());
    }

    #[test]
    fn debug_output_hides_the_code() {
        let invite = NewInvite {
            code: InviteCode::parse(SAMPLE).unwrap(),
            expires_at: String::new(),
        };
        let debug = format!("{invite:?}");
        assert!(debug.contains("redacted"));
        assert!(!debug.contains("ABCD"));
    }

    #[test]
    fn a_code_is_valid_for_1_to_90_days_and_for_14_by_default() {
        assert_eq!(ValidDays::new(0), None);
        assert!(ValidDays::new(1).is_some());
        assert!(ValidDays::new(90).is_some());
        assert_eq!(ValidDays::new(91), None);
        assert_eq!(Some(ValidDays::default()), ValidDays::new(14));
    }

    #[sqlx::test]
    async fn the_database_holds_only_the_hash_of_the_code(pool: PgPool) {
        let code = new_code(&pool).await;
        // The whole row as text, so a new column cannot hide the code.
        let row = sqlx::query!(
            r#"SELECT code_hash, invites::text AS "row!", used_at IS NULL AS "unused!"
               FROM invites"#
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.code_hash, Sha256::digest(code.0.as_bytes()).to_vec());
        assert!(row.unused);
        assert!(!row.row.contains(&code.0), "{}", row.row);
        assert!(!row.row.contains(&code.shown()), "{}", row.row);
    }

    #[sqlx::test]
    async fn a_code_expires_after_the_chosen_days(pool: PgPool) {
        let invite = create(&pool, ValidDays::new(30).unwrap()).await.unwrap();
        let row = sqlx::query!(
            r#"SELECT (extract(epoch FROM expires_at - created_at))::int8 AS "seconds!",
                      to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')
                          AS "shown!"
               FROM invites"#
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(row.seconds, 30 * 24 * 60 * 60);
        assert_eq!(invite.expires_at, row.shown);
        assert!(invite.expires_at.ends_with(" UTC"));
    }

    #[sqlx::test]
    async fn a_code_works_once_and_a_used_code_is_refused(pool: PgPool) {
        let code = new_code(&pool).await;
        let first = add(&pool, "ravi").await.unwrap();
        let second = add(&pool, "asha").await.unwrap();
        assert!(is_open(&pool, &code).await.unwrap());
        assert!(take(&pool, &code, first).await);

        assert!(!is_open(&pool, &code).await.unwrap());
        assert!(!take(&pool, &code, second).await);
        assert!(!take(&pool, &code, first).await);
        let used_by = sqlx::query_scalar!("SELECT used_by FROM invites")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(used_by, Some(first));
    }

    #[sqlx::test]
    async fn an_expired_code_is_refused(pool: PgPool) {
        let code = new_code(&pool).await;
        let user = add(&pool, "ravi").await.unwrap();
        sqlx::query!("UPDATE invites SET expires_at = now() - interval '1 second'")
            .execute(&pool)
            .await
            .unwrap();
        assert!(!is_open(&pool, &code).await.unwrap());
        assert!(!take(&pool, &code, user).await);
        let used = sqlx::query_scalar!(r#"SELECT used_at IS NOT NULL AS "used!" FROM invites"#)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert!(!used);
    }

    #[sqlx::test]
    async fn an_unknown_code_is_refused(pool: PgPool) {
        new_code(&pool).await;
        let user = add(&pool, "ravi").await.unwrap();
        let unknown = InviteCode::parse(SAMPLE).unwrap();
        assert!(!is_open(&pool, &unknown).await.unwrap());
        assert!(!take(&pool, &unknown, user).await);
    }

    #[sqlx::test]
    async fn a_rolled_back_sign_up_leaves_the_code_unused(pool: PgPool) {
        let code = new_code(&pool).await;
        let user = add(&pool, "ravi").await.unwrap();
        let mut tx = pool.begin().await.unwrap();
        assert!(redeem(&mut tx, &code, user).await.unwrap());
        tx.rollback().await.unwrap();
        assert!(is_open(&pool, &code).await.unwrap());
    }

    #[sqlx::test]
    async fn only_one_of_two_sign_ups_at_the_same_time_gets_the_code(pool: PgPool) {
        let code = new_code(&pool).await;
        let first = add(&pool, "ravi").await.unwrap();
        let second = add(&pool, "asha").await.unwrap();
        let mut tx = pool.begin().await.unwrap();
        assert!(redeem(&mut tx, &code, first).await.unwrap());

        // The second call waits for the row lock of the first.
        let other = tokio::spawn({
            let (pool, code) = (pool.clone(), code.clone());
            async move { take(&pool, &code, second).await }
        });
        wait_for_a_blocked_query(&pool).await;
        tx.commit().await.unwrap();
        assert!(!other.await.unwrap());
    }

    /// Return when a query of this test database waits for a lock.
    async fn wait_for_a_blocked_query(pool: &PgPool) {
        for _ in 0..500 {
            let waiting = sqlx::query_scalar!(
                r#"SELECT count(*) AS "count!" FROM pg_stat_activity
                   WHERE datname = current_database() AND wait_event_type = 'Lock'"#
            )
            .fetch_one(pool)
            .await
            .unwrap();
            if waiting > 0 {
                return;
            }
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        panic!("no query waited for a lock");
    }

    #[sqlx::test]
    async fn the_invite_stays_when_its_user_is_deleted(pool: PgPool) {
        let code = new_code(&pool).await;
        let user = add(&pool, "ravi").await.unwrap();
        assert!(take(&pool, &code, user).await);
        sqlx::query!("DELETE FROM users WHERE id = $1", user)
            .execute(&pool)
            .await
            .unwrap();
        let row = sqlx::query!(r#"SELECT used_by, used_at IS NOT NULL AS "used!" FROM invites"#)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(row.used_by, None);
        assert!(row.used);
        assert!(!is_open(&pool, &code).await.unwrap());
    }

    #[sqlx::test(migrations = false)]
    async fn a_database_without_the_table_says_what_to_do(pool: PgPool) {
        let error = create(&pool, ValidDays::default()).await.unwrap_err();
        assert!(matches!(error, CreateInviteError::NoTable), "{error}");
        assert!(error.to_string().contains("Start the API once"));
    }
}
