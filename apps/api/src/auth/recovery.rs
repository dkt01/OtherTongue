//! Recovery codes (`docs/specs/auth.md` sections 3.4, 4.3 and 5.6).
//!
//! Each account has a set of [`SET_SIZE`] codes. A code sets a new password
//! once. The database keeps only the SHA-256 hash of each code.

use data_encoding::BASE32_NOPAD;
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use crate::auth::code;
use crate::error::ApiError;

/// Codes in a set.
pub const SET_SIZE: usize = 10;
/// Random bytes in a code (80 bits).
const CODE_BYTES: usize = 10;
/// Characters of a code: [`CODE_BYTES`] in base32 without padding.
const CODE_CHARS: usize = 16;

/// A recovery code. It is a secret, so `Debug` hides it.
#[derive(Clone, PartialEq, Eq)]
pub struct RecoveryCode(String);

impl std::fmt::Debug for RecoveryCode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("RecoveryCode(<redacted>)")
    }
}

impl RecoveryCode {
    /// A new code from the random generator of the operating system.
    fn generate() -> Result<Self, getrandom::Error> {
        let mut bytes = [0; CODE_BYTES];
        getrandom::fill(&mut bytes)?;
        Ok(Self(BASE32_NOPAD.encode(&bytes)))
    }

    /// Read a code that a user typed. Spaces, `-` and lowercase are accepted.
    /// `None` means a wrong code: it needs no database call.
    pub fn parse(input: &str) -> Option<Self> {
        code::normalize(input, CODE_CHARS).map(Self)
    }

    /// The form for a person: 4 groups of 4, joined by `-`. Never log it.
    pub fn shown(&self) -> String {
        code::grouped(&self.0)
    }

    /// What the database stores.
    fn hash(&self) -> Vec<u8> {
        Sha256::digest(self.0.as_bytes()).to_vec()
    }
}

/// Give the account a new set of codes, in the transaction of `conn`. Each
/// older code stops working. Returns the codes in their shown form: this is
/// the only copy.
///
/// The caller locks the user row first, or made the account in this
/// transaction. So two calls for one account cannot leave two sets.
pub async fn replace_all(conn: &mut PgConnection, user_id: Uuid) -> Result<Vec<String>, ApiError> {
    let codes = (0..SET_SIZE)
        .map(|_| RecoveryCode::generate())
        .collect::<Result<Vec<_>, _>>()
        .map_err(|err| ApiError::Internal(Box::new(err)))?;
    sqlx::query!("DELETE FROM recovery_codes WHERE user_id = $1", user_id)
        .execute(&mut *conn)
        .await?;
    let hashes: Vec<Vec<u8>> = codes.iter().map(RecoveryCode::hash).collect();
    sqlx::query!(
        "INSERT INTO recovery_codes (code_hash, user_id)
         SELECT code_hash, $2 FROM UNNEST($1::bytea[]) AS new(code_hash)",
        &hashes,
        user_id,
    )
    .execute(&mut *conn)
    .await?;
    Ok(codes.iter().map(RecoveryCode::shown).collect())
}

/// Whether `code` is an unused code of the account. It changes nothing.
pub async fn is_unused(
    db: impl PgExecutor<'_>,
    user_id: Uuid,
    code: &RecoveryCode,
) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT user_id FROM recovery_codes WHERE user_id = $1 AND code_hash = $2",
        user_id,
        code.hash(),
    )
    .fetch_optional(db)
    .await?;
    Ok(row.is_some())
}

/// Use up a code of the account. `false` when the account does not have it,
/// also when a parallel request used it first.
pub async fn take(
    conn: &mut PgConnection,
    user_id: Uuid,
    code: &RecoveryCode,
) -> Result<bool, sqlx::Error> {
    let row = sqlx::query!(
        "DELETE FROM recovery_codes WHERE user_id = $1 AND code_hash = $2 RETURNING user_id",
        user_id,
        code.hash(),
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.is_some())
}

/// How many unused codes the account has.
pub async fn unused_count(db: impl PgExecutor<'_>, user_id: Uuid) -> Result<u32, ApiError> {
    let count = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM recovery_codes WHERE user_id = $1"#,
        user_id
    )
    .fetch_one(db)
    .await?;
    u32::try_from(count).map_err(|err| ApiError::Internal(Box::new(err)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_code_is_4_groups_of_4_base32_characters() {
        let code = RecoveryCode::generate().unwrap();
        let shown = code.shown();
        let groups: Vec<&str> = shown.split('-').collect();
        assert_eq!(groups.len(), 4);
        for group in groups {
            assert_eq!(group.len(), 4);
            assert!(
                group
                    .bytes()
                    .all(|b| matches!(b, b'A'..=b'Z' | b'2'..=b'7'))
            );
        }
        assert_eq!(RecoveryCode::parse(&shown), Some(code));
        assert_ne!(
            RecoveryCode::generate().unwrap(),
            RecoveryCode::generate().unwrap()
        );
    }

    #[test]
    fn typed_input_is_read_without_spaces_and_hyphens_in_any_case() {
        let code = RecoveryCode::parse("ABCD-EFGH-JKLM-NPQR").unwrap();
        for input in [
            "abcdefghjklmnpqr",
            " abcd efgh jklm npqr ",
            "ABCDEFGH-JKLMNPQR",
        ] {
            assert_eq!(RecoveryCode::parse(input), Some(code.clone()), "{input:?}");
        }
        assert_eq!(code.hash(), Sha256::digest(b"ABCDEFGHJKLMNPQR").to_vec());
    }

    #[test]
    fn a_wrong_form_is_refused() {
        for input in [
            "",
            "ABCD-EFGH-JKLM-NPQ",
            "ABCD-EFGH-JKLM-NPQRS",
            // `0`, `1`, `8` and `9` are not base32 characters.
            "ABCD-EFGH-JKLM-NPQ0",
            "ABCD_EFGH_JKLM_NPQR",
            "ABCD-EFGH-JKLM-NPQé",
            &format!("ABCD-EFGH-JKLM-NPQR{}", " ".repeat(128)),
        ] {
            assert_eq!(RecoveryCode::parse(input), None, "{input:?}");
        }
    }

    #[test]
    fn debug_output_hides_the_code() {
        let code = RecoveryCode::parse("ABCD-EFGH-JKLM-NPQR").unwrap();
        assert!(!format!("{code:?}").contains("ABCD"));
    }
}
