//! Command line of the API binary. With no argument it starts the server. The
//! other commands are for the operator, inside the container
//! (`docs/specs/auth.md` section 10).

use std::ffi::OsString;
use std::io::Write;

use sqlx::PgPool;

use crate::auth::invite::{self, CreateInviteError, ValidDays};

/// Printed after a wrong argument.
pub const USAGE: &str = "usage: othertongue-api [invite create [--days <1 to 90>]]";

/// What the binary does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Command {
    /// Start the API server.
    Serve,
    /// Make one invite code.
    InviteCreate {
        /// How long the code stays valid.
        days: ValidDays,
    },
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
    let days = match args[..] {
        [] => return Ok(Command::Serve),
        ["invite", "create"] => ValidDays::default(),
        ["invite", "create", "--days", days] => days
            .parse()
            .ok()
            .and_then(ValidDays::new)
            .ok_or(UsageError)?,
        _ => return Err(UsageError),
    };
    Ok(Command::InviteCreate { days })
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
    tracing::info!(target: "security", event = "invite_created");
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
        ] {
            assert_eq!(run(args), Err(UsageError), "{args:?}");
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
