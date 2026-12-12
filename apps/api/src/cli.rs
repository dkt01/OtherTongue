//! Command line of the API binary. With no argument it starts the server. The
//! other commands are for the operator, inside the container
//! (`docs/specs/auth.md` section 10).

use std::ffi::OsString;
use std::io::Write;

use sqlx::PgPool;

use crate::auth::email::Email;
use crate::auth::invite::{self, CreateInviteError, ValidDays};
use crate::review::reviewers::{self, Change, ReviewerError, RoleId};

/// Printed after a wrong argument.
pub const USAGE: &str = "usage: othertongue-api [invite create [--days <1 to 90>] \
    | reviewer grant <username> <role ID> [--rebind] | reviewer revoke <username>]";

/// What the binary does.
#[derive(Clone, PartialEq, Eq)]
pub enum Command {
    /// Start the API server.
    Serve,
    /// Make one invite code.
    InviteCreate {
        /// How long the code stays valid.
        days: ValidDays,
    },
    /// Give an account the reviewer role.
    ReviewerGrant {
        /// The name of the account.
        username: String,
        /// The role ID, not checked yet.
        role_id: String,
        /// Move a role ID with no account to this account.
        rebind: bool,
    },
    /// Remove the reviewer role of an account.
    ReviewerRevoke {
        /// The name of the account.
        username: String,
    },
}

/// A username is personal data, so `Debug` hides the arguments of the reviewer
/// commands.
impl std::fmt::Debug for Command {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Serve => f.write_str("Serve"),
            Self::InviteCreate { days } => write!(f, "InviteCreate({days:?})"),
            Self::ReviewerGrant { .. } => f.write_str("ReviewerGrant(..)"),
            Self::ReviewerRevoke { .. } => f.write_str("ReviewerRevoke(..)"),
        }
    }
}

/// The arguments are not a command.
#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("wrong arguments")]
pub struct UsageError;

/// Read the arguments after the program name.
pub fn parse(args: impl IntoIterator<Item = OsString>) -> Result<Command, UsageError> {
    let args: Vec<String> = args
        .into_iter()
        .map(|arg| arg.into_string().map_err(|_| UsageError))
        .collect::<Result<_, _>>()?;
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        [] => Ok(Command::Serve),
        ["invite", "create"] => Ok(Command::InviteCreate {
            days: ValidDays::default(),
        }),
        ["invite", "create", "--days", days] => days
            .parse()
            .ok()
            .and_then(ValidDays::new)
            .map(|days| Command::InviteCreate { days })
            .ok_or(UsageError),
        ["reviewer", "grant", username, role_id] => reviewer_grant(username, role_id, false),
        ["reviewer", "grant", username, role_id, "--rebind"] => {
            reviewer_grant(username, role_id, true)
        }
        ["reviewer", "revoke", username] if !is_option(username) => Ok(Command::ReviewerRevoke {
            username: username.to_owned(),
        }),
        _ => Err(UsageError),
    }
}

/// No username and no role ID starts with `-`, so such an argument is a mistake.
fn is_option(argument: &str) -> bool {
    argument.starts_with('-')
}

fn reviewer_grant(username: &str, role_id: &str, rebind: bool) -> Result<Command, UsageError> {
    if is_option(username) || is_option(role_id) {
        return Err(UsageError);
    }
    Ok(Command::ReviewerGrant {
        username: username.to_owned(),
        role_id: role_id.to_owned(),
        rebind,
    })
}

/// Why `reviewer grant` or `reviewer revoke` failed.
#[derive(Debug, thiserror::Error)]
pub enum ReviewerCommandError {
    /// A reviewer must have an address to write to.
    #[error(
        "OT_REVIEWER_CONTACT_EMAIL is not set. Set it for the API, then run this command again"
    )]
    NoContactAddress,
    /// The role ID breaks the pattern.
    #[error(
        "the role ID is not valid: use lowercase letters and digits in parts joined by \"-\", start with a letter, at most 32 characters"
    )]
    BadRoleId,
    /// The change failed.
    #[error(transparent)]
    Reviewer(#[from] ReviewerError),
}

/// Give an account the reviewer role. Returns the message for the operator. It
/// does not name the account.
pub async fn grant_reviewer(
    pool: &PgPool,
    contact: Option<&Email>,
    username: &str,
    role_id: &str,
    rebind: bool,
) -> Result<String, ReviewerCommandError> {
    if contact.is_none() {
        return Err(ReviewerCommandError::NoContactAddress);
    }
    let role_id = RoleId::parse(role_id).ok_or(ReviewerCommandError::BadRoleId)?;
    let change = reviewers::grant(pool, username, &role_id, rebind).await?;
    let role_id = role_id.as_str();
    Ok(match change {
        Change::Rebound => format!("Moved the role ID {role_id} to the account."),
        Change::Unchanged => format!("Nothing changed: the account is the reviewer {role_id}."),
        _ => format!("The account is the reviewer {role_id} now."),
    })
}

/// Remove the reviewer role of an account. Its profile keeps the role ID.
pub async fn revoke_reviewer(
    pool: &PgPool,
    username: &str,
) -> Result<&'static str, ReviewerCommandError> {
    Ok(match reviewers::revoke(pool, username).await? {
        Change::Unchanged => "Nothing changed: the account does not have the reviewer role.",
        _ => "Removed the reviewer role. The role ID stays with the account.",
    })
}

/// Why `invite create` failed.
#[derive(Debug, thiserror::Error)]
pub enum InviteCommandError {
    /// No code was made.
    #[error(transparent)]
    Create(#[from] CreateInviteError),
    /// The code was stored, but the operator did not get it.
    #[error("cannot print the invite code: {0}. Run the command again for a new code.")]
    Output(#[from] std::io::Error),
}

/// Make an invite code and write it to `out`. This is the only time that the
/// code is shown. It never goes to the log.
pub async fn create_invite(
    pool: &PgPool,
    days: ValidDays,
    out: &mut impl Write,
) -> Result<(), InviteCommandError> {
    let invite = invite::create(pool, days).await?;
    writeln!(out, "Invite code: {}", invite.code.shown())?;
    writeln!(out, "Expires: {}", invite.expires_at)?;
    out.flush()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(args: &[&str]) -> Result<Command, UsageError> {
        parse(args.iter().map(OsString::from))
    }

    fn invite_for(days: u8) -> Command {
        Command::InviteCreate {
            days: ValidDays::new(days).unwrap(),
        }
    }

    #[test]
    fn no_argument_starts_the_server() {
        assert_eq!(run(&[]), Ok(Command::Serve));
    }

    #[test]
    fn invite_create_takes_a_number_of_days() {
        assert_eq!(run(&["invite", "create"]), Ok(invite_for(14)));
        assert_eq!(run(&["invite", "create", "--days", "1"]), Ok(invite_for(1)));
        assert_eq!(
            run(&["invite", "create", "--days", "90"]),
            Ok(invite_for(90))
        );
    }

    #[test]
    fn other_arguments_are_refused() {
        for args in [
            &["invite"][..],
            &["serve"],
            &["--help"],
            &["invite", "list"],
            &["invite", "create", "extra"],
            &["invite", "create", "--days"],
            &["invite", "create", "--days", "0"],
            &["invite", "create", "--days", "91"],
            &["invite", "create", "--days", "256"],
            &["invite", "create", "--days", "-1"],
            &["invite", "create", "--days", "ten"],
            &["invite", "create", "--days", "7", "extra"],
            &["reviewer"],
            &["reviewer", "grant"],
            &["reviewer", "grant", "ravi"],
            &["reviewer", "grant", "ravi", "ns-1", "extra"],
            &["reviewer", "grant", "ravi", "ns-1", "--rebind", "extra"],
            &["reviewer", "grant", "ravi", "--rebind"],
            &["reviewer", "grant", "--rebind", "ravi", "ns-1"],
            &["reviewer", "grant", "--rebind", "ns-1"],
            &["reviewer", "revoke"],
            &["reviewer", "revoke", "--rebind"],
            &["reviewer", "revoke", "ravi", "ns-1"],
        ] {
            assert_eq!(run(args), Err(UsageError), "{args:?}");
        }
    }

    #[test]
    fn the_reviewer_commands_take_their_arguments() {
        let grant = |rebind| Command::ReviewerGrant {
            username: "ravi".to_owned(),
            role_id: "ns-1".to_owned(),
            rebind,
        };
        assert_eq!(
            run(&["reviewer", "grant", "ravi", "ns-1"]),
            Ok(grant(false))
        );
        assert_eq!(
            run(&["reviewer", "grant", "ravi", "ns-1", "--rebind"]),
            Ok(grant(true))
        );
        assert_eq!(
            run(&["reviewer", "revoke", "ravi"]),
            Ok(Command::ReviewerRevoke {
                username: "ravi".to_owned()
            })
        );
    }

    #[test]
    fn debug_output_hides_the_username() {
        for args in [
            &["reviewer", "grant", "ravi", "ns-1"][..],
            &["reviewer", "revoke", "ravi"],
        ] {
            assert!(!format!("{:?}", run(args)).contains("ravi"));
        }
    }

    /// A writer that always fails, like a closed pipe.
    struct Closed;

    impl Write for Closed {
        fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
            Err(std::io::ErrorKind::BrokenPipe.into())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    #[sqlx::test]
    async fn a_code_that_cannot_be_printed_is_an_error(pool: PgPool) {
        let error = create_invite(&pool, ValidDays::default(), &mut Closed)
            .await
            .unwrap_err();
        assert!(matches!(error, InviteCommandError::Output(_)), "{error}");
    }
}
