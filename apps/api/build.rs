//! `sqlx::migrate!` embeds the migration files. Build again when they change.

fn main() {
    println!("cargo:rerun-if-changed=migrations");
}
