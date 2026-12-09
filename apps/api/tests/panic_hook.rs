//! A panic logs its source location and never its message, which can quote input.
//!
//! The hook and the log subscriber are global to a process, and the point is
//! what reaches stderr. So the test runs itself again as a child process and
//! reads all of the output of the child.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::process::Command;

const CHILD: &str = "OT_TEST_PANIC_CHILD";
const SECRET: &str = "detail-that-must-not-leak";

#[test]
fn panic_logs_the_location_without_the_message() {
    if std::env::var_os(CHILD).is_some() {
        tracing_subscriber::fmt()
            .with_ansi(false)
            .with_writer(std::io::stderr)
            .init();
        othertongue_api::install_panic_hook();
        // A formatted message, like the one of a failed string slice.
        let input = String::from(SECRET);
        assert!(
            std::thread::spawn(move || panic!("{input}"))
                .join()
                .is_err()
        );
        return;
    }

    let output = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "panic_logs_the_location_without_the_message"])
        .arg("--nocapture")
        .env(CHILD, "1")
        .env("RUST_BACKTRACE", "1")
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    assert!(output.status.success(), "{stdout}{stderr}");
    for expected in ["ERROR", "panic_hook.rs", "line=", "column="] {
        assert!(stderr.contains(expected), "lacks {expected:?}: {stderr}");
    }
    assert!(!stderr.contains(SECRET), "{stderr}");
    assert!(!stdout.contains(SECRET), "{stdout}");
}
