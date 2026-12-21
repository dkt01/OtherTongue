//! Roles of an account (`docs/specs/auth.md` sections 4.1 and 5.1).

use serde::Serialize;
use sqlx::PgConnection;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;

/// A role of an account. Each value is a row of the `roles` table.
///
/// The API can send this enum in a response, so a new value after the first
/// release of such a path needs a new API prefix (ADR-0015 section 2, rule 2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    /// Each account that sign-up makes.
    Student,
    /// No route grants it yet.
    Teacher,
    /// No route grants it yet.
    Admin,
    /// A native speaker who reviews content. No route grants it: the admin
    /// command `reviewer grant` does.
    Reviewer,
}

impl Role {
    /// The name in the `roles` table. The same text as in JSON.
    pub fn name(self) -> &'static str {
        match self {
            Self::Student => "student",
            Self::Teacher => "teacher",
            Self::Admin => "admin",
            Self::Reviewer => "reviewer",
        }
    }

    /// The role with this name in the `roles` table, if there is one.
    pub fn from_name(name: &str) -> Option<Self> {
        [Self::Student, Self::Teacher, Self::Admin, Self::Reviewer]
            .into_iter()
            .find(|role| role.name() == name)
    }

    /// The roles of the names in a row. An unknown name cannot be in the table
    /// (`user_roles.role` references `roles`), so it is a server fault. The log gets the name: a role name is not personal
    /// data.
    pub fn parse_all(names: &[String]) -> Result<Vec<Self>, ApiError> {
        names
            .iter()
            .map(|name| {
                Self::from_name(name)
                    .ok_or_else(|| ApiError::Internal(format!("unknown role {name:?}").into()))
            })
            .collect()
    }
}

/// The role that sign-up gives. The handler and the database write both use it.
pub const SIGN_UP_ROLE: Role = Role::Student;

/// Give a new account the role of sign-up: `student`, and no other role
/// (`docs/specs/auth.md` section 5.2, step 5.2).
///
/// A repeated call changes nothing.
pub async fn add_sign_up_role(conn: &mut PgConnection, user_id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO user_roles (user_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        user_id,
        SIGN_UP_ROLE.name(),
    )
    .execute(conn)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::users::tests::add;
    use crate::db::MIGRATOR;
    use sqlx::PgPool;
    use std::collections::BTreeSet;

    /// Every value. `name` fails to build when a new value has no arm.
    const ALL: [Role; 4] = [Role::Student, Role::Teacher, Role::Admin, Role::Reviewer];

    /// The migration before the one that adds `reviewer`.
    const BEFORE_REVIEWER: i64 = 20_261_211_134_103;

    async fn roles_of(pool: &PgPool, user_id: Uuid) -> Vec<String> {
        sqlx::query_scalar!(
            "SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role",
            user_id
        )
        .fetch_all(pool)
        .await
        .unwrap()
    }

    async fn table(pool: &PgPool) -> Vec<String> {
        sqlx::query_scalar!("SELECT name FROM roles ORDER BY name")
            .fetch_all(pool)
            .await
            .unwrap()
    }

    #[sqlx::test]
    async fn the_migrations_add_the_4_roles(pool: PgPool) {
        assert_eq!(
            table(&pool).await,
            ["admin", "reviewer", "student", "teacher"]
        );
    }

    #[test]
    fn the_json_form_is_the_name_in_the_table() {
        for role in ALL {
            assert_eq!(serde_json::to_value(role).unwrap(), role.name());
        }
    }

    #[sqlx::test]
    async fn the_roles_table_has_exactly_the_values_of_the_enum(pool: PgPool) {
        let rows: BTreeSet<String> = table(&pool).await.into_iter().collect();
        let values: BTreeSet<String> = ALL.iter().map(|r| r.name().to_owned()).collect();
        assert_eq!(rows, values);
    }

    #[sqlx::test]
    async fn sign_up_gives_only_the_student_role(pool: PgPool) {
        let id = add(&pool, "ravi").await.unwrap();
        assert_eq!(roles_of(&pool, id).await, Vec::<String>::new());
        let mut conn = pool.acquire().await.unwrap();
        add_sign_up_role(&mut conn, id).await.unwrap();
        assert_eq!(roles_of(&pool, id).await, ["student"]);
    }

    #[sqlx::test]
    async fn a_repeated_sign_up_role_changes_nothing(pool: PgPool) {
        let id = add(&pool, "ravi").await.unwrap();
        let mut conn = pool.acquire().await.unwrap();
        add_sign_up_role(&mut conn, id).await.unwrap();
        add_sign_up_role(&mut conn, id).await.unwrap();
        assert_eq!(roles_of(&pool, id).await, ["student"]);
    }

    #[sqlx::test]
    async fn a_role_for_an_unknown_account_is_an_error(pool: PgPool) {
        let mut conn = pool.acquire().await.unwrap();
        let error = add_sign_up_role(&mut conn, Uuid::new_v4())
            .await
            .unwrap_err();
        let constraint = error.as_database_error().and_then(|e| e.constraint());
        assert_eq!(constraint, Some("user_roles_user_id_fkey"));
    }

    /// The down step also works when an account has the role. It keeps the
    /// other roles of that account.
    #[sqlx::test]
    async fn the_down_step_removes_the_reviewer_role_and_its_grants(pool: PgPool) {
        let id = add(&pool, "ravi").await.unwrap();
        let mut conn = pool.acquire().await.unwrap();
        add_sign_up_role(&mut conn, id).await.unwrap();
        drop(conn);
        sqlx::query!(
            "INSERT INTO user_roles (user_id, role) VALUES ($1, $2)",
            id,
            Role::Reviewer.name()
        )
        .execute(&pool)
        .await
        .unwrap();

        MIGRATOR.undo(&pool, BEFORE_REVIEWER).await.unwrap();

        assert_eq!(table(&pool).await, ["admin", "student", "teacher"]);
        assert_eq!(roles_of(&pool, id).await, ["student"]);
    }
}
