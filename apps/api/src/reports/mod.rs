//! Problem reports (`docs/specs/problem-report.md`): the fields, the public
//! issue and the publisher that sends it.
//!
//! The report text lives in memory only. Nothing here logs it.

pub mod github;
pub mod private;
pub mod store;

use std::collections::HashSet;
use std::fmt::{self, Debug};
use std::future::Future;
use std::num::NonZeroU32;
use std::pin::Pin;
use std::sync::{Arc, LazyLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tokio::time::Instant;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::ApiError;

/// Build numbers of the public releases, from their release notes. Add the
/// number of each release that Alpha 1 serves. Another build shows `unknown`.
pub const PUBLIC_BUILDS: &[u64] = &[427];
/// Most Unicode scalar values of the report text.
pub const MAX_TEXT_CHARS: usize = 2000;
/// Time from the reservation in which the one create request must end.
pub const DEADLINE: Duration = Duration::from_secs(10);

/// An ID older than this cannot start a create attempt.
const MAX_ID_AGE: Duration = Duration::from_secs(24 * 60 * 60);
/// An ID further in the future than this is refused.
const MAX_ID_AHEAD: Duration = Duration::from_secs(5 * 60);

/// The IDs of each pack that shipped. The lesson IDs are among them.
const SHIPPED: &str = include_str!("../../../../content/shipped-ids.json");

static LESSONS: LazyLock<HashSet<String>> = LazyLock::new(|| {
    #[derive(Deserialize)]
    struct Shipped {
        id: String,
    }
    // A test reads the file, so a fault here cannot reach a release. With no
    // list, each lesson ID is refused.
    serde_json::from_str::<Vec<Shipped>>(SHIPPED)
        .unwrap_or_default()
        .into_iter()
        .map(|entry| entry.id)
        .filter(|id| id.starts_with("te-lesson-"))
        .collect()
});

/// What a report is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
#[schema(as = ReportCategory)]
pub enum Category {
    AppBug,
    ContentError,
    Accessibility,
    Other,
}

impl Category {
    fn display_name(self) -> &'static str {
        match self {
            Self::AppBug => "App bug",
            Self::ContentError => "Content error",
            Self::Accessibility => "Accessibility",
            Self::Other => "Other",
        }
    }

    fn label(self) -> Option<&'static str> {
        match self {
            Self::AppBug => Some("bug"),
            Self::ContentError => Some("content-error"),
            Self::Accessibility => Some("accessibility"),
            Self::Other => None,
        }
    }
}

/// The screen where the learner opened the form.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
#[schema(as = ReportScreen)]
pub enum Screen {
    Lessons,
    Script,
    Lesson,
    Dictionary,
    Settings,
    Other,
}

impl Screen {
    fn display_name(self) -> &'static str {
        match self {
            Self::Lessons => "Lessons",
            Self::Script => "Script",
            Self::Lesson => "Lesson",
            Self::Dictionary => "Dictionary",
            Self::Settings => "Settings",
            Self::Other => "Other",
        }
    }
}

/// Request body of `POST /api/v1/problem-reports`. Other fields are ignored.
// No `Debug`, so the text cannot reach a log.
#[derive(Deserialize, ToSchema)]
pub struct ProblemReport {
    /// A UUIDv7 that the client makes, lowercase with hyphens. A repeat with
    /// the same ID asks for the outcome of the first submission.
    pub submission_id: String,
    pub category: Category,
    /// 1 to 2000 characters after trimming, with LF line endings.
    #[schema(min_length = 1, max_length = 2000)]
    pub text: String,
    pub screen: Screen,
    /// A public lesson ID. Only with `screen: "lesson"`.
    pub lesson_id: Option<String>,
}

/// The public issue: all that leaves the server.
#[derive(Clone, PartialEq, Eq, Serialize)]
pub struct Issue {
    pub title: String,
    pub body: String,
    pub labels: Vec<&'static str>,
}

/// The body holds the report text, so `Debug` hides it.
impl Debug for Issue {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Issue")
            .field("title", &self.title)
            .field("labels", &self.labels)
            .finish_non_exhaustive()
    }
}

/// What became of one create request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// GitHub confirmed the issue with this number.
    Created(NonZeroU32),
    /// No issue was created.
    Refused,
    /// GitHub may have the request.
    Unknown,
}

/// The future of [`Publisher::publish`].
pub type PublishFuture<'a> = Pin<Box<dyn Future<Output = Outcome> + Send + 'a>>;

/// Sends an issue to the tracker. It makes at most one create request, with no
/// retry and no redirect. The caller drops the future at `deadline` and takes
/// the outcome as unknown. So, if the time ends before the create request
/// starts (for example in a token step), return [`Outcome::Refused`].
pub trait Publisher: Debug + Send + Sync {
    fn publish<'a>(&'a self, issue: &'a Issue, deadline: Instant) -> PublishFuture<'a>;
}

/// The publisher and the allowlists of the report route.
#[derive(Debug, Clone)]
pub struct ReportConfig {
    /// `None` turns reports off: the server has no GitHub App credential.
    pub publisher: Option<Arc<dyn Publisher>>,
    /// Build numbers that an issue can show.
    pub builds: &'static [u64],
    /// Lesson IDs that a test sets in place of the shipped ones.
    pub lessons: Option<&'static [&'static str]>,
}

impl Default for ReportConfig {
    fn default() -> Self {
        Self {
            publisher: None,
            builds: PUBLIC_BUILDS,
            lessons: None,
        }
    }
}

impl ReportConfig {
    fn has_lesson(&self, id: &str) -> bool {
        match self.lessons {
            Some(lessons) => lessons.contains(&id),
            None => LESSONS.contains(id),
        }
    }

    /// Check the fields and the text, and build the issue. `build` is the
    /// build number of the app.
    pub fn issue(&self, report: &ProblemReport, build: Option<u64>) -> Result<Issue, ApiError> {
        let text = report.text.replace("\r\n", "\n").replace('\r', "\n");
        let text = text.trim();
        if text.is_empty() || text.chars().count() > MAX_TEXT_CHARS {
            return Err(ApiError::InvalidBody);
        }
        let place = match &report.lesson_id {
            None => format!("Screen: {}", report.screen.display_name()),
            Some(id) if report.screen == Screen::Lesson && self.has_lesson(id) => {
                format!("Lesson: {id}")
            }
            Some(_) => return Err(ApiError::InvalidBody),
        };
        if private::is_private(text)? {
            return Err(ApiError::PrivateReportText);
        }
        let build = build
            .filter(|build| self.builds.contains(build))
            .map_or_else(|| "unknown".to_owned(), |build| build.to_string());
        let category = report.category.display_name();
        let mut body = format!("Category: {category}\nApp build: {build}\n{place}\n");
        // A blank line, then an indented code block: GitHub shows the text as
        // it is, with no markup and no mention.
        for line in text.split('\n') {
            body.push_str("\n    ");
            body.push_str(line);
        }
        Ok(Issue {
            title: format!("In-app report: {category}"),
            body,
            labels: std::iter::once("in-app-report")
                .chain(report.category.label())
                .collect(),
        })
    }
}

/// The age of a submission ID, for a new create attempt. An ID with no receipt
/// that is too old may have made an issue, so its outcome is unknown.
pub fn check_id_age(id: Uuid) -> Result<(), ApiError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| ApiError::Internal(Box::new(error)))?;
    let [a, b, c, d, e, f, ..] = id.into_bytes();
    let made = Duration::from_millis(u64::from_be_bytes([0, 0, a, b, c, d, e, f]));
    if now.saturating_sub(made) > MAX_ID_AGE {
        return Err(ApiError::ReportOutcomeUnknown);
    }
    if made.saturating_sub(now) > MAX_ID_AHEAD {
        return Err(ApiError::InvalidBody);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_shipped_lessons_are_the_allowlist() {
        assert!(LESSONS.contains("te-lesson-anusvara"));
        assert!(LESSONS.iter().all(|id| id.starts_with("te-lesson-")));
        assert!(!LESSONS.contains("te-akka"));
    }
}
