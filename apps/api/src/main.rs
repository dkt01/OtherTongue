//! Other Tongue API entry point: the server, and the admin commands.

use std::io::IsTerminal;
use std::process::ExitCode;
use std::sync::Arc;

use othertongue_api::auth::cookie::CookieConfig;
use othertongue_api::auth::invite::ValidDays;
use othertongue_api::auth::rate_limits::{Clock, RateLimits};
use othertongue_api::cli::{self, Command, MergeDate};
use othertongue_api::config::{CommandConfig, Config, audio_dir_from_env, contact_email_from_env};
use othertongue_api::db;
use othertongue_api::mail::Mailer;
use othertongue_api::reports::ReportConfig;
use othertongue_api::reports::github::GitHubPublisher;
use othertongue_api::review::exports::ExportError;
use othertongue_api::state::AppState;
use tracing_subscriber::fmt::MakeWriter;
use tracing_subscriber::{EnvFilter, fmt};
use uuid::Uuid;

#[tokio::main]
async fn main() -> ExitCode {
    let command = match cli::parse(std::env::args_os().skip(1)) {
        Ok(command) => command,
        Err(err) => {
            eprintln!("Error: {err}\n{}", cli::USAGE);
            return ExitCode::from(2);
        }
    };
    let result = match command {
        Command::Serve => serve().await,
        Command::InviteCreate { days } => create_invite(days).await,
        Command::ReviewerGrant {
            username,
            role_id,
            rebind,
        } => grant_reviewer(&username, &role_id, rebind).await,
        Command::ReviewerRevoke { username } => revoke_reviewer(&username).await,
        Command::ReviewLoad => load_review_set().await,
        Command::ReviewAssign { batch, role_id } => assign_reviewer(&batch, &role_id).await,
        Command::ReviewSetClose { batch } => close_set(&batch).await,
        Command::ReviewExportCreate => create_export().await,
        Command::ReviewExportVoid { id } => void_export(id).await,
        Command::ReviewExportApplied { id, date } => apply_export(id, &date).await,
        Command::ReviewPurge { dry_run } => purge_review(dry_run).await,
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("Error: {err}");
            // A date out of range is a wrong argument, which only the record
            // of the export shows.
            if matches!(err.downcast_ref(), Some(ExportError::DateOutOfRange)) {
                eprintln!("{}", cli::USAGE);
                return ExitCode::from(2);
            }
            ExitCode::FAILURE
        }
    }
}

/// Run `invite create`. Standard output holds the code only, so the log goes
/// to standard error.
async fn create_invite(days: ValidDays) -> Result<(), Box<dyn std::error::Error>> {
    let config = CommandConfig::from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    let pool = db::connect(&config.database_url).await?;
    cli::create_invite(&pool, days, &mut std::io::stdout()).await?;
    pool.close().await;
    Ok(())
}

/// Run `reviewer grant`. The message and the log go to standard error.
async fn grant_reviewer(
    username: &str,
    role_id: &str,
    rebind: bool,
) -> Result<(), Box<dyn std::error::Error>> {
    let config = CommandConfig::from_env()?;
    let contact = contact_email_from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    let pool = db::connect(&config.database_url).await?;
    let message = cli::grant_reviewer(&pool, contact.as_ref(), username, role_id, rebind).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `reviewer revoke`.
async fn revoke_reviewer(username: &str) -> Result<(), Box<dyn std::error::Error>> {
    let config = CommandConfig::from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    let pool = db::connect(&config.database_url).await?;
    let message = cli::revoke_reviewer(&pool, username).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review load`. The set comes on standard input.
async fn load_review_set() -> Result<(), Box<dyn std::error::Error>> {
    cli::refuse_terminal(std::io::stdin().is_terminal())?;
    let config = CommandConfig::from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    let pool = db::connect(&config.database_url).await?;
    let audio_dir = audio_dir_from_env();
    let message =
        cli::load_review_set(&pool, std::io::stdin().lock(), audio_dir.as_deref()).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review assign`.
async fn assign_reviewer(batch: &str, role_id: &str) -> Result<(), Box<dyn std::error::Error>> {
    let config = CommandConfig::from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    let pool = db::connect(&config.database_url).await?;
    let message = cli::assign_reviewer(&pool, batch, role_id).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// The database of an admin command that reads no standard input. The log goes
/// to standard error.
async fn command_pool() -> Result<sqlx::PgPool, Box<dyn std::error::Error>> {
    let config = CommandConfig::from_env()?;
    init_logs(config.json_logs, std::io::stderr);
    Ok(db::connect(&config.database_url).await?)
}

/// Run `review set close`.
async fn close_set(batch: &str) -> Result<(), Box<dyn std::error::Error>> {
    let pool = command_pool().await?;
    let message = cli::close_set(&pool, batch).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review export create`. Standard output holds the JSON only.
async fn create_export() -> Result<(), Box<dyn std::error::Error>> {
    let pool = command_pool().await?;
    let message = cli::create_export(&pool, &mut std::io::stdout()).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review export void`.
async fn void_export(id: Uuid) -> Result<(), Box<dyn std::error::Error>> {
    let pool = command_pool().await?;
    let message = cli::void_export(&pool, id).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review export applied`.
async fn apply_export(id: Uuid, date: &MergeDate) -> Result<(), Box<dyn std::error::Error>> {
    let pool = command_pool().await?;
    let message = cli::apply_export(&pool, id, date).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Run `review purge`.
async fn purge_review(dry_run: bool) -> Result<(), Box<dyn std::error::Error>> {
    let pool = command_pool().await?;
    let message = cli::purge_review(&pool, dry_run).await?;
    pool.close().await;
    eprintln!("{message}");
    Ok(())
}

/// Set up the log and the panic hook.
fn init_logs<W>(json: bool, writer: W)
where
    W: for<'a> MakeWriter<'a> + Send + Sync + 'static,
{
    // An invalid RUST_LOG falls back to "info"; a warning is logged below.
    let (filter, bad_filter) = match EnvFilter::try_from_default_env() {
        Ok(f) => (f, None),
        Err(e) if std::env::var_os("RUST_LOG").is_some() => (EnvFilter::new("info"), Some(e)),
        Err(_) => (EnvFilter::new("info"), None),
    };
    let logs = fmt().with_env_filter(filter).with_writer(writer);
    if json {
        logs.json().init();
    } else {
        logs.init();
    }
    othertongue_api::install_panic_hook();
    if let Some(err) = bad_filter {
        tracing::warn!(%err, "invalid RUST_LOG; using \"info\"");
    }
}

/// Run the API server.
async fn serve() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env()?;
    init_logs(config.json_logs, std::io::stdout);

    // A schema file that does not compile stops the start, not a push.
    othertongue_api::sync::warm_up()
        .inspect_err(|err| tracing::error!(%err, "event schemas not ready"))?;

    // Fail before the port opens, so a client never reaches an API without its database.
    let pool = db::connect_and_migrate(&config.database_url)
        .await
        .inspect_err(|err| tracing::error!(%err, "database not ready"))?;
    tracing::info!("database ready");

    let mail = match &config.mail {
        Some(mail_config) => {
            Mailer::start(mail_config).inspect_err(|err| tracing::error!(%err, "mail not ready"))?
        }
        None => {
            tracing::warn!(
                "OT_SMTP_HOST is not set: mail is off and the email endpoints return 503 email_unavailable"
            );
            Mailer::disabled()
        }
    };

    let mut reports = ReportConfig::default();
    match &config.github_app {
        Some(app) => {
            let publisher = GitHubPublisher::new(app)
                .inspect_err(|err| tracing::error!(%err, "problem reports not ready"))?;
            reports.publisher = Some(Arc::new(publisher));
        }
        None => tracing::info!(
            "no OT_GITHUB_APP_* variable is set: problem reports are off and return 503 report_unavailable"
        ),
    }

    if config.lacks_trusted_proxy() {
        tracing::warn!(
            "OT_TRUSTED_PROXY is not set. Behind a reverse proxy, all users then have the address of the proxy and share its rate limits"
        );
    }

    if config.contact_email.is_none() {
        tracing::warn!(
            "OT_CONTACT_EMAIL is not set. The app and the review portal show no contact address, and reviewer grant refuses to run"
        );
    }

    let listener = tokio::net::TcpListener::bind(config.addr).await?;
    tracing::info!(addr = %config.addr, "listening");
    // Make the dummy password hash now, so no sign-in pays for it. Without it
    // a sign-in for an unknown name would fail in a way that shows the name
    // is unknown, so the server does not start.
    othertongue_api::auth::password::warm_up()
        .inspect_err(|err| tracing::error!(%err, "password hashing not ready"))?;
    othertongue_api::auth::session::spawn_cleanup(pool.clone());
    let state = AppState::new(pool)
        .with_cookies(CookieConfig::from_origin(&config.public_origin))
        .with_public_origin(config.public_origin.clone())
        .with_mail(mail)
        .with_min_app_build(config.min_app_build)
        .with_trusted_proxy(config.trusted_proxy)
        .with_contact_email(config.contact_email)
        .with_audio_dir(config.audio_dir)
        .with_reports(reports)
        .with_rate_limits(RateLimits::alpha1(), Clock::system());
    othertongue_api::serve(listener, state, shutdown_signal()).await?;
    Ok(())
}

/// Resolve when the process receives Ctrl+C (or SIGTERM on Unix).
/// If a signal handler cannot be installed, that branch never resolves,
/// so a setup failure cannot stop the server.
async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(err) = tokio::signal::ctrl_c().await {
            tracing::error!(%err, "cannot listen for Ctrl+C");
            std::future::pending::<()>().await;
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut s) => {
                s.recv().await;
            }
            Err(err) => {
                tracing::error!(%err, "cannot listen for SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        () = ctrl_c => {},
        () = terminate => {},
    }
    tracing::info!("shutting down");
}
