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

/// How long one statement of the server can run. PostgreSQL then cancels it.
/// The admin commands have no such limit.
const STATEMENT_TIMEOUT: Duration = Duration::from_secs(5);

/// True when the database is too busy: the pool cannot get a connection within
/// 10 seconds, or a query runs longer than 5 seconds. The API answers `503`.
pub(crate) fn is_overload(error: &sqlx::Error) -> bool {
    matches!(error, sqlx::Error::PoolTimedOut)
        // `query_canceled` of PostgreSQL.
        || error
            .as_database_error()
            .and_then(|db| db.code())
            .as_deref()
            == Some("57014")
}

/// True when the database has no such table: no server has applied the
/// migrations. An admin command runs none.
pub(crate) fn is_missing_table(error: &sqlx::Error) -> bool {
    // `undefined_table` of PostgreSQL.
    error
        .as_database_error()
        .and_then(|db| db.code())
        .as_deref()
        == Some("42P01")
}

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
    #[error(
        "PostgreSQL {min} or later is required, but server_version_num is {0}",
        min = MIN_SERVER_VERSION / 10_000
    )]
    ServerTooOld(i32),
    /// A migration did not apply.
    #[error("cannot apply the migrations: {0}")]
    Migrate(#[source] sqlx::migrate::MigrateError),
}

/// Connect, check the server version and apply the pending migrations
/// (ADR-0005 section 5: the API runs migrations at start).
pub async fn connect_and_migrate(url: &DatabaseUrl) -> Result<PgPool, DbError> {
    let pool = connect_with(url, true).await?;
    // A migration can take longer than a request, so it runs with no limit.
    let mut conn = pool.acquire().await.map_err(DbError::Connect)?;
    sqlx::query("SET statement_timeout = 0")
        .execute(&mut *conn)
        .await
        .map_err(DbError::Connect)?;
    let migrated = MIGRATOR.run(&mut *conn).await;
    // A failed reset must not hide the migration error, so check that first.
    let reset = sqlx::query("RESET statement_timeout")
        .execute(&mut *conn)
        .await;
    drop(conn);
    migrated.map_err(DbError::Migrate)?;
    reset.map_err(DbError::Connect)?;
    Ok(pool)
}

/// Connect and check the server version, with no change to the schema. For the
/// admin commands: only the server applies migrations. A statement has no time
/// limit here, because an export or a purge can run long.
pub async fn connect(url: &DatabaseUrl) -> Result<PgPool, DbError> {
    connect_with(url, false).await
}

async fn connect_with(url: &DatabaseUrl, statement_limit: bool) -> Result<PgPool, DbError> {
    connect_with_timeout(url, ACQUIRE_TIMEOUT, statement_limit).await
}

/// [`connect_with`] with a chosen wait, so a test does not take the full one.
async fn connect_with_timeout(
    url: &DatabaseUrl,
    acquire_timeout: Duration,
    statement_limit: bool,
) -> Result<PgPool, DbError> {
    let mut options = PgConnectOptions::from_str(url.expose()).map_err(|_| DbError::InvalidUrl)?;
    if statement_limit {
        options = options.options([(
            "statement_timeout",
            STATEMENT_TIMEOUT.as_millis().to_string(),
        )]);
    }
    let pool = PgPoolOptions::new()
        .max_connections(MAX_CONNECTIONS)
        .acquire_timeout(acquire_timeout)
        .connect_with(options)
        .await
        .map_err(DbError::Connect)?;
    check_version(server_version(&pool).await?)?;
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
    use sqlx::migrate::MigrationType;

    /// Number of migrations that the database records as applied.
    async fn applied(pool: &PgPool) -> usize {
        use sqlx::migrate::Migrate;
        let mut conn = pool.acquire().await.unwrap();
        conn.list_applied_migrations("_sqlx_migrations")
            .await
            .unwrap()
            .len()
    }

    /// Versions of the embedded migration files of one direction.
    fn versions(wanted: fn(&MigrationType) -> bool) -> Vec<i64> {
        MIGRATOR
            .iter()
            .filter(|m| wanted(&m.migration_type))
            .map(|m| m.version)
            .collect()
    }

    fn up_migrations() -> usize {
        versions(MigrationType::is_up_migration).len()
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
        assert_eq!(
            versions(MigrationType::is_up_migration),
            versions(MigrationType::is_down_migration)
        );
    }

    #[sqlx::test(migrations = false)]
    async fn the_test_server_is_new_enough(pool: PgPool) {
        check_version(server_version(&pool).await.unwrap()).unwrap();
    }

    #[test]
    fn an_old_server_is_refused() {
        let error = check_version(150_010).unwrap_err();
        assert!(matches!(error, DbError::ServerTooOld(150_010)));
        assert!(error.to_string().starts_with("PostgreSQL 16 or later"));
        assert!(check_version(160_000).is_ok());
    }

    #[sqlx::test(migrations = false)]
    async fn a_slow_statement_is_cancelled_and_is_an_overload(pool: PgPool) {
        // The test pool has no timeout, so set the one that `connect` sets.
        let mut conn = pool.acquire().await.unwrap();
        sqlx::query("SET statement_timeout = 100")
            .execute(&mut *conn)
            .await
            .unwrap();
        let error = sqlx::query("SELECT pg_sleep(5)")
            .execute(&mut *conn)
            .await
            .unwrap_err();
        assert!(is_overload(&error));
        assert!(is_overload(&sqlx::Error::PoolTimedOut));
        assert!(!is_overload(&sqlx::Error::RowNotFound));
    }

    #[tokio::test]
    async fn the_server_pool_has_a_statement_timeout_and_the_admin_pool_has_none() {
        let url = DatabaseUrl::new(std::env::var("DATABASE_URL").unwrap());
        let show = |pool: PgPool| async move {
            sqlx::query_scalar::<_, String>("SHOW statement_timeout")
                .fetch_one(&pool)
                .await
                .unwrap()
        };
        assert_eq!(show(connect_with(&url, true).await.unwrap()).await, "5s");
        assert_eq!(show(connect(&url).await.unwrap()).await, "0");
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
        let error = connect_with_timeout(&url, Duration::from_millis(500), false)
            .await
            .unwrap_err();
        assert!(matches!(error, DbError::Connect(_)));
        assert!(!format!("{error} {error:?}").contains("s3cretpw"));
    }
}
