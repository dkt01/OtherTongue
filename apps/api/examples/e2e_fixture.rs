//! Test data for the end-to-end tests of the web app against the real API
//! (`apps/web/e2e/api/`, docs/building.md). It is not part of the API binary.
//!
//! It takes the settings of the API server from the environment. So the
//! username rules, the password hash and the session are those of the API.
//! `user` and `session` print one line of JSON.
//!
//! ```text
//! e2e_fixture database                      drop and make the database of the run
//! e2e_fixture user <username> <password>    add an account
//! e2e_fixture session <username>            start a session, as a sign-in does
//! ```

use std::error::Error;
use std::io::Write;

use othertongue_api::auth::cookie::{CookieConfig, RequestCookies};
use othertongue_api::auth::password::{HashQueue, NewPassword};
use othertongue_api::auth::session::{self, AuthMethod};
use othertongue_api::auth::username::Username;
use othertongue_api::auth::{role, users};
use othertongue_api::config::Config;
use othertongue_api::db;
use serde_json::json;
use sqlx::Postgres;
use sqlx::migrate::MigrateDatabase;
use sqlx::postgres::PgConnectOptions;

/// `database` drops a database, so it takes only names that the tests make.
const DATABASE_PREFIX: &str = "ot_e2e_";

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let config = Config::from_env()?;
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args[..] {
        ["database"] => recreate_database(config.database_url.expose()).await,
        ["user", name, password] => add_user(&config, name, password).await,
        ["session", name] => start_session(&config, name).await,
        _ => Err("usage: database | user <username> <password> | session <username>".into()),
    }
}

async fn recreate_database(url: &str) -> Result<(), Box<dyn Error>> {
    let options: PgConnectOptions = url.parse()?;
    if !options
        .get_database()
        .is_some_and(|name| name.starts_with(DATABASE_PREFIX))
    {
        return Err(format!("the database name must start with {DATABASE_PREFIX}").into());
    }
    Postgres::force_drop_database(url).await?;
    Postgres::create_database(url).await?;
    Ok(())
}

async fn add_user(config: &Config, name: &str, password: &str) -> Result<(), Box<dyn Error>> {
    let username = Username::parse(name).map_err(|_| "invalid username")?;
    let password = NewPassword::parse(password).map_err(|_| "weak password")?;
    let hash = HashQueue::default().hash(password).await?;
    let pool = db::connect(&config.database_url).await?;
    let mut tx = pool.begin().await?;
    let id = users::create(&mut tx, &username, &hash).await?;
    role::add_sign_up_role(&mut tx, id).await?;
    tx.commit().await?;
    print(&json!({ "userId": id }))
}

async fn start_session(config: &Config, name: &str) -> Result<(), Box<dyn Error>> {
    let username = Username::parse(name).map_err(|_| "invalid username")?;
    let pool = db::connect(&config.database_url).await?;
    let mut tx = pool.begin().await?;
    let account = users::find_for_login(&mut tx, username.canonical())
        .await?
        .ok_or("no account has this username")?;
    let started = session::start(
        &mut tx,
        account.id,
        AuthMethod::Password,
        &RequestCookies::default(),
    )
    .await
    .map_err(|err| format!("{err:?}"))?;
    tx.commit().await?;
    let names = CookieConfig::from_origin(&config.public_origin);
    print(&json!([
        { "name": names.session_name(), "value": started.session.expose(), "sameSite": "Lax" },
        { "name": names.device_name(), "value": started.device.expose(), "sameSite": "Strict" },
    ]))
}

/// Standard output is the answer of a command. The tests read it.
fn print(answer: &serde_json::Value) -> Result<(), Box<dyn Error>> {
    writeln!(std::io::stdout(), "{answer}")?;
    Ok(())
}
