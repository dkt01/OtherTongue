//! PostgreSQL connection, server version check and migrations.

use std::str::FromStr;
use std::time::Duration;

use sqlx::PgPool;
use sqlx::migrate::Migrator;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};

use crate::config::DatabaseUrl;

/// The migrations in `apps/api/migrations`, embedded in the binary.
pub static MIGRATOR: Migrator = sqlx::migrate!();

/// Oldest PostgreSQL version that the API accepts (ADR-0001), as `server_version_num`.
const MIN_SERVER_VERSION: i32 = 160_000;

/// Most connections that one API process opens.
const MAX_CONNECTIONS: u32 = 5;

/// How long to wait for a connection, at start-up and for each request.
const ACQUIRE_TIMEOUT: Duration = Duration::from_secs(10);

/// The database is not ready for the API. No message contains the connection URL.
#[derive(Debug, thiserror::Error)]
pub enum DbError {
    /// The URL does not parse. The cause is left out: it can quote the URL.
    #[error("the database URL is not a valid PostgreSQL connection URL")]
    InvalidUrl,
    /// No connection, or the version query failed.
    #[error("cannot use the database: {0}")]
    Connect(#[source] sqlx::Error),
    /// The server is older than ADR-0001 allows.
    #[error("PostgreSQL 16 or later is required, but server_version_num is {0}")]
    ServerTooOld(i32),
    /// A migration did not apply.
    #[error("cannot apply the migrations: {0}")]
    Migrate(#[source] sqlx::migrate::MigrateError),
}

/// Connect, check the server version and apply the pending migrations
/// (ADR-0005 section 5: the API runs migrations at start).
pub async fn connect_and_migrate(url: &DatabaseUrl) -> Result<PgPool, DbError> {
    let options = PgConnectOptions::from_str(url.expose()).map_err(|_| DbError::InvalidUrl)?;
    let pool = PgPoolOptions::new()
        .max_connections(MAX_CONNECTIONS)
        .acquire_timeout(ACQUIRE_TIMEOUT)
        .connect_with(options)
        .await
        .map_err(DbError::Connect)?;
    check_version(server_version(&pool).await?)?;
    MIGRATOR.run(&pool).await.map_err(DbError::Migrate)?;
    Ok(pool)
}

async fn server_version(pool: &PgPool) -> Result<i32, DbError> {
    sqlx::query_scalar!(r#"SELECT current_setting('server_version_num')::int4 AS "version!""#)
        .fetch_one(pool)
        .await
        .map_err(DbError::Connect)
}

fn check_version(version: i32) -> Result<(), DbError> {
    if version < MIN_SERVER_VERSION {
        return Err(DbError::ServerTooOld(version));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Versions of the migrations that the database records as applied.
    async fn applied(pool: &PgPool) -> usize {
        use sqlx::migrate::Migrate;
        let mut conn = pool.acquire().await.unwrap();
        conn.list_applied_migrations("_sqlx_migrations")
            .await
            .unwrap()
            .len()
    }

    fn up_migrations() -> usize {
        MIGRATOR
            .iter()
            .filter(|m| m.migration_type.is_up_migration())
            .count()
    }

    #[sqlx::test(migrations = false)]
    async fn migrations_apply_revert_and_apply_again(pool: PgPool) {
        MIGRATOR.run(&pool).await.unwrap();
        assert_eq!(applied(&pool).await, up_migrations());
        MIGRATOR.undo(&pool, 0).await.unwrap();
        assert_eq!(applied(&pool).await, 0);
        MIGRATOR.run(&pool).await.unwrap();
        assert_eq!(applied(&pool).await, up_migrations());
    }

    #[test]
    fn every_migration_has_an_up_and_a_down_step() {
        assert!(up_migrations() > 0);
        let versions = |up: bool| -> Vec<i64> {
            MIGRATOR
                .iter()
                .filter(|m| m.migration_type.is_down_migration() != up)
                .map(|m| m.version)
                .collect()
        };
        assert_eq!(versions(true), versions(false));
    }

    #[sqlx::test(migrations = false)]
    async fn the_test_server_is_new_enough(pool: PgPool) {
        check_version(server_version(&pool).await.unwrap()).unwrap();
    }

    #[test]
    fn an_old_server_is_refused() {
        assert!(matches!(
            check_version(150_010),
            Err(DbError::ServerTooOld(150_010))
        ));
        assert!(check_version(160_000).is_ok());
    }

    #[tokio::test]
    async fn a_bad_url_is_refused_without_quoting_it() {
        let url = DatabaseUrl::new("postgres://app:s3cretpw@localhost:notaport/db".into());
        let error = connect_and_migrate(&url).await.unwrap_err();
        assert!(matches!(error, DbError::InvalidUrl));
        assert!(!format!("{error} {error:?}").contains("s3cretpw"));
    }

    #[tokio::test]
    async fn an_unreachable_server_is_an_error_without_the_password() {
        // Nothing listens on port 1.
        let url = DatabaseUrl::new("postgres://app:s3cretpw@127.0.0.1:1/db".into());
        let error = connect_and_migrate(&url).await.unwrap_err();
        assert!(matches!(error, DbError::Connect(_)));
        assert!(!format!("{error} {error:?}").contains("s3cretpw"));
    }
}
