//! Other Tongue API server entry point.

use othertongue_api::config::Config;
use othertongue_api::db;
use othertongue_api::mail::Mailer;
use othertongue_api::state::AppState;
use tracing_subscriber::{EnvFilter, fmt};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env()?;

    // An invalid RUST_LOG falls back to "info"; a warning is logged below.
    let (filter, bad_filter) = match EnvFilter::try_from_default_env() {
        Ok(f) => (f, None),
        Err(e) if std::env::var_os("RUST_LOG").is_some() => (EnvFilter::new("info"), Some(e)),
        Err(_) => (EnvFilter::new("info"), None),
    };
    if config.json_logs {
        fmt().json().with_env_filter(filter).init();
    } else {
        fmt().with_env_filter(filter).init();
    }
    othertongue_api::install_panic_hook();
    if let Some(err) = bad_filter {
        tracing::warn!(%err, "invalid RUST_LOG; using \"info\"");
    }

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

    let listener = tokio::net::TcpListener::bind(config.addr).await?;
    tracing::info!(addr = %config.addr, "listening");
    let state = AppState::new(pool)
        .with_mail(mail)
        .with_min_app_build(config.min_app_build);
    axum::serve(listener, othertongue_api::app(state))
        .with_graceful_shutdown(shutdown_signal())
        .await?;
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
