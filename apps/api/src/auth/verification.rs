//! Verification of an email address (`docs/specs/auth.md` section 5.7).

use sqlx::PgConnection;
use uuid::Uuid;

use crate::auth::email::Email;
use crate::auth::email_token::{self, Purpose};
use crate::auth::token::Token;
use crate::auth::users;
use crate::error::ApiError;
use crate::mail::{Mail, Mailer};

/// The mail that follows the commit of a new pending address. It holds a token
/// and an address, so it has no `Debug`.
pub struct Pending {
    user_id: Uuid,
    address: Email,
    action: Action,
}

enum Action {
    /// Send the link to the address.
    Link(Token),
    /// Another account has the address: tell that account.
    TellOwner(Uuid),
}

/// The database step of section 5.7, in the transaction that sets the pending
/// address. When another account has the address, no token is made. The
/// caller checks first that mail is on, and calls [`Pending::send`] after the
/// commit.
pub async fn prepare(
    conn: &mut PgConnection,
    user_id: Uuid,
    address: Email,
) -> Result<Pending, ApiError> {
    let action = match users::other_owner(conn, &address, user_id).await? {
        Some(owner) => Action::TellOwner(owner),
        None => Action::Link(
            email_token::insert(conn, user_id, Purpose::Verify, address.as_str()).await?,
        ),
    };
    Ok(Pending {
        user_id,
        address,
        action,
    })
}

impl Pending {
    /// Hand the mail to the mail module.
    pub fn send(self, mailer: &Mailer) {
        let to = self.address.as_str();
        match &self.action {
            Action::Link(token) => {
                let mail = Mail::Verification {
                    token: token.expose(),
                };
                send_after_commit(mailer, self.user_id, to, mail);
            }
            Action::TellOwner(owner) => {
                send_after_commit(mailer, *owner, to, Mail::AddressInUse);
            }
        }
    }
}

/// Send a mail about a change that is already stored. A refusal or a failure
/// of the mail module does not change the answer of the request.
pub fn send_after_commit(mailer: &Mailer, user_id: Uuid, to: &str, mail: Mail<'_>) {
    // The error names no address and no token.
    if let Err(err) = mailer.send(user_id, to, mail) {
        tracing::error!(%user_id, %err, "cannot send a mail");
    }
}
