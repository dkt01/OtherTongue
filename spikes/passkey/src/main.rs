//! Passkey spike (OtherTongue-iq3.11). THROWAWAY. NOT PRODUCTION AUTH.
//!
//! In-memory only: all users, passkeys and sessions are lost on restart.
//! No rate limits. No email reset. See docs/spikes/0005-passkeys.md.
//!
//! Configuration (environment variables):
//! - `OT_RP_ID`        relying party ID, default `localhost`
//! - `OT_RP_ORIGIN`    exact web origin, default `http://localhost:8080`
//! - `OT_EXTRA_ORIGINS` comma-separated extra allowed origins (optional)
//! - `OT_BIND`         listen address, default `127.0.0.1:8080`

mod app;
mod password;
mod store;
mod username;

use std::process::ExitCode;

use webauthn_rs::prelude::Url;

pub struct Config {
    pub rp_id: String,
    pub rp_origin: Url,
    pub extra_origins: Vec<Url>,
    pub bind: String,
}

fn config_from_env() -> Result<Config, String> {
    let rp_id = std::env::var("OT_RP_ID").unwrap_or_else(|_| "localhost".into());
    let origin_raw =
        std::env::var("OT_RP_ORIGIN").unwrap_or_else(|_| "http://localhost:8080".into());
    let rp_origin =
        Url::parse(&origin_raw).map_err(|e| format!("OT_RP_ORIGIN is not a URL: {e}"))?;
    let mut extra_origins = Vec::new();
    if let Ok(list) = std::env::var("OT_EXTRA_ORIGINS") {
        for item in list.split(',').map(str::trim).filter(|s| !s.is_empty()) {
            let url = Url::parse(item)
                .map_err(|e| format!("OT_EXTRA_ORIGINS item {item:?} is not a URL: {e}"))?;
            extra_origins.push(url);
        }
    }
    let bind = std::env::var("OT_BIND").unwrap_or_else(|_| "127.0.0.1:8080".into());
    Ok(Config {
        rp_id,
        rp_origin,
        extra_origins,
        bind,
    })
}

#[tokio::main]
async fn main() -> ExitCode {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,webauthn_rs_core=warn".into()),
        )
        .init();

    let config = match config_from_env() {
        Ok(c) => c,
        Err(e) => {
            tracing::error!("{e}");
            return ExitCode::FAILURE;
        }
    };

    let state = match app::AppState::new(&config) {
        Ok(s) => s,
        Err(e) => {
            tracing::error!("cannot start: {e}");
            return ExitCode::FAILURE;
        }
    };

    let listener = match tokio::net::TcpListener::bind(&config.bind).await {
        Ok(l) => l,
        Err(e) => {
            tracing::error!("cannot bind {}: {e}", config.bind);
            return ExitCode::FAILURE;
        }
    };

    tracing::info!(
        rp_id = %config.rp_id,
        origin = %config.rp_origin,
        bind = %config.bind,
        "passkey spike listening; open the origin URL in a browser"
    );

    let router = app::router(state);
    if let Err(e) = axum::serve(listener, router)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
    {
        tracing::error!("server error: {e}");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}
