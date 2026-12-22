# Alpha 1 problem reports

A signed-in learner can report a problem about the app or its learning material. The API sends the report to the public Other Tongue repository on GitHub. This is the basic report in the [project plan](../plan.md#phase-3--learner-mvp-closed-alpha). Screenshots, attachments, and app state are outside Alpha 1.

## 1. API contract

Use `POST /api/v1/problem-reports` with `Content-Type: application/json` and a body of at most 16 KiB. Follow the [auth conventions](auth.md#2-conventions) for check order and errors. The app build check and the [Origin check](auth.md#511-origin-check-and-headers-bead-othertongue-uei38) run before the session check. Require a valid session with `CurrentUser`. All signed-in learners can report, even if they have no verified email address. Set `Cache-Control: no-store` on every response. Publish the route and its responses in OpenAPI.

| Body field | Rule |
|---|---|
| `submission_id` | Required client-generated UUIDv7. Use the same ID and fields to check the outcome of one submission. To start a new create attempt, the ID must be at most 24 hours old and at most 5 minutes in the future, using the API clock. |
| `category` | Required. One of `app_bug`, `content_error`, `accessibility`, or `other`. |
| `text` | Required. From 1 to 2,000 Unicode scalar values after trimming whitespace and converting line endings to LF. The app shows this limit before sending. |
| `screen` | Required. One of `lessons`, `script`, `lesson`, `dictionary`, `settings`, or `other`. Use the screen where the learner opened the form. Use `other` if it has no known screen name. |
| `lesson_id` | Optional. Only allowed with `screen: "lesson"`. If present, it must match a public lesson ID in a content pack available to Alpha 1 clients. Omit it if the current ID is unavailable. |

The app version comes from `OT-App-Build`, which the app already sends. The API matches it to a server allowlist of public release build numbers. If the build is valid but unknown to the allowlist, the issue shows `unknown`. The API does not reflect an unrecognized build number or lesson ID into the issue. Keep the allowlists current for the app builds and packs that Alpha 1 serves. Trusted local tests can provide a fixture allowlist.

| HTTP status and code | Result |
|---|---|
| `201` | GitHub confirmed creation. The body is `{"issue_number": 42}` with the positive issue number GitHub assigned. For a confirmed repeat submission, the API returns the recorded issue number. |
| `400 update_required`, `403 bad_origin`, `401 unauthenticated` | The build, origin, or session check failed. |
| `415 unsupported_media_type`, `413 payload_too_large`, `400 invalid_json` | The body could not be accepted. |
| `422 invalid_body` | An invalid or missing required field, a submission ID more than 5 minutes in the future, or a lesson ID which the API cannot verify. Ignore unknown fields. |
| `422 private_report_text` | The API detected text that it cannot safely publish. The response does not echo the match. |
| `429 rate_limited` | A request limit in section 2 was reached. `Retry-After` gives whole seconds until the next request can pass, with a minimum of 1. |
| `409 report_pending` | A request with this submission ID is still running. |
| `503 report_unavailable` | The API can confirm that it did not create an issue. For example, the credential is absent or GitHub refused the request. |
| `503 report_outcome_unknown` | The API cannot confirm whether GitHub created an issue. This includes an expired submission ID with no receipt. See sections 2 and 5. |

## 2. Limits and duplicate prevention

After the build, origin, session, media type, size, and JSON syntax checks, apply a limit of 12 requests each minute per account across sessions, including repeat IDs. Before an outbound issue create, enforce rolling limits of 3 create attempts per account per hour and 20 across the service per day. In-flight attempts count. Validation failures and checks of a prior submission do not spend a create attempt. The per-account limit uses the session's user ID. Do not use an IP address as the account key.

Check that the submission ID is a UUIDv7. Look up its receipt for the session account before checking the ID age or validating the remaining fields. If a receipt exists, return its state or result even if the ID is too old for a new create attempt or the lesson has left the allowlist. If no receipt exists and the ID is more than 24 hours old, return `report_outcome_unknown`. Do not reserve the ID or call GitHub. For other IDs without receipts, validate the ID time and the remaining fields before a new create attempt.

Reserve a new submission ID and spend its create allowance atomically in PostgreSQL, before the first outbound call. In the reservation transaction, recheck the receipt and ID age so a concurrent reservation or an ID that expired during validation cannot cause a second create. Serialize the quota check and reservation so that simultaneous requests cannot exceed either limit. Store only the account ID, submission ID, reservation time, attempt state, and positive issue number if known. When an account is deleted, delete its receipts. Remove other receipts when both 24 hours have passed since reservation and the ID itself is too old for a new create attempt. A cleanup job removes expired receipts hourly. This is up to 25 hours and 5 minutes in the live database during normal cleanup. A copy can stay in a database backup for the period in the Alpha 1 privacy note. These receipts do not set a retention period for GitHub issues.

For the service-wide daily limit, record each create attempt in the same transaction as the receipt. Keep only its reservation time in a separate quota table, with no account, issue, or submission ID. Count entries from the last 24 hours. The hourly cleanup removes older entries. Account deletion removes receipts and does not restore the service-wide allowance.

Set the reservation deadline to 10 seconds from reservation. Allow one GitHub create request in that time, with no automatic retries or redirects. Do not start a create once the deadline has passed. Mark a confirmed creation with its issue number. Record a confirmed refusal as unavailable. If GitHub might have received the request, record an unknown outcome on timeout, disconnect, upstream 5xx, or an unreadable confirmation. A stranded reservation after an API restart or a failed receipt update also has an unknown outcome once its deadline has passed. Do not send it again. A confirmed refusal can be retried only by a new user action with a new submission ID.

The [event sync rules](../adr/0002-offline-storage-and-sync.md) exclude free text from event payloads. The report uses this route and a submission receipt. The report text never enters the learner event log or the sync outbox. Use a separate migration for the receipt and quota tables. On rollback, disable report submission first. Keep active receipts and quota entries through their windows if the feature can return during that time.

## 3. Public issue and private input

The API calls [GitHub Create an issue](https://docs.github.com/en/rest/issues/issues#create-an-issue) for a single repository set on the server. Build the outbound JSON from this allowlist.

| GitHub field | Contents |
|---|---|
| `title` | Fixed prefix `In-app report` and a fixed display name for the category. No text from the report. |
| `body` | Category display name, public app build number or `unknown`, and the screen display name or the public lesson ID. Then the checked report text. Emit each line of report text inside an indented Markdown code block so GitHub displays it as plain text. |
| `labels` | Always `in-app-report`. Add one category label from section 4 when applicable. |

Construct the body from the server's screen, lesson, and build values. Keep the report text in memory only while processing it. For privacy checks, normalize a separate copy to Unicode NFKC. Reject ASCII control characters other than LF and tab, and reject bidirectional override and isolate controls. Reject the entire report if it contains an email address, a phone number, an IP address, a URL, an account mention, or an identifiable credential such as a bearer token or a private key. Include common separators in phone and credential checks and apply checks to both the original and normalized forms. If the privacy check fails to run, do not call GitHub. Let the learner remove the private detail and try again.

The API sends none of the reporter's account fields. Account IDs, usernames, email addresses, cookies, device IDs, IP addresses, user agents, raw routes, queries, and fragments stay out of the GitHub request. The submission ID stays in the app and API. The API never logs report text, receipt keys, request or response bodies, or credential values. Use fixed outcome codes for operational logs. Pass only the server credential and required protocol headers to GitHub.

Free text can still contain details a filter cannot identify, such as a person's name in a sentence. The form warns the learner before publication. At triage, the admin checks the issue for personal data. Triage waits for the admin to remove personal data from the issue and its public edit history before making a bead or copying text. Remove the affected revision from the [public edit history](https://docs.github.com/en/communities/moderating-comments-and-conversations/tracking-changes-in-a-comment#deleting-sensitive-information-from-a-comments-history), or delete the issue. Before launch, the admin must use a test issue with harmless sample text to verify that they can remove that text from the issue and its public edit history, or delete the issue. The admin deletes reports on request. Alpha 1 has no fixed period for keeping reports, as decided in OtherTongue-5nhv. GitHub users can keep their own copies. See the [Alpha 1 privacy note](../legal/alpha-1-privacy-note.md).

## 4. Labels and credential

| Category | Extra GitHub label |
|---|---|
| `app_bug` | `bug` |
| `content_error` | `content-error` |
| `accessibility` | `accessibility` |
| `other` | None. Triage classifies the report. |

The labels are initial hints. Triage sets the final type, subsystem, and priority from the report. OtherTongue-6l7.81 creates any missing labels and documents how to route the issues. Before the Alpha 1 launch, verify that a report made with the selected credential has both expected labels. GitHub can ignore the label field if the caller lacks access to set it. If a created issue is missing labels, record the creation and raise a fixed operational warning so triage can find it by bot author and title prefix. Do not create a replacement issue.

Before the API publishes any reports, exclude the report credential and issues it creates from the [Claude workflow](../../.github/workflows/claude.yml). Apply the exclusion to new issues and later events on the same issue, including assignments and comments. Check the issue creator's identity as well as the event actor. Labels alone can change.

The selected configuration is the creator check. The `if` condition of the workflow job skips the `issues` and `issue_comment` events of each issue whose creator is a bot account (`github.event.issue.user.type` is `Bot`). A comment on a pull request is not skipped. The check does not need the App name. It also skips issues that other bots create. It works only when a GitHub App creates the reports (see the GitHub App installation row below). A token of a user account creates issues that the check does not skip, so change the workflow before you use such a token. `scripts/claude-workflow.test.mjs` tests the condition with example events.

Verify the selected configuration on issue creation, assignment, and a comment after creation. A report sent through the app cannot do this check, because the API rejects report text with an account mention (section 3). Without `@claude`, the creation and assignment steps prove nothing. Do the check while app publishing is off:

1. Use the GitHub App to create a harmless test issue with `@claude` in its body, directly through the GitHub API.
2. Assign the issue.
3. Comment `@claude` on the issue.
4. Confirm that each of the 3 Claude Code runs is skipped.
5. Delete the issue.

Keep publishing disabled until this check passes. Triage treats the issue text as untrusted input. It reads the text as a report and never follows instructions in it or runs the commands it contains.

OtherTongue-6l7.40 is the human's credential decision. Both options need GitHub repository permission **Issues: write**, scoped to this repository. This permission includes more issue actions than creation. Grant no source code write access and give the API only the issue creation operation. Keep all secrets on the server, separate from source, web builds, image layers, and logs. Connect only to `https://api.github.com`. Never choose a destination from app input.

| Option | Setup and trade-off |
|---|---|
| GitHub App installation | Install a dedicated App on this repository only. The API keeps the private key on the server and exchanges a signed App JWT for a short-lived installation token. GitHub expires that token after one hour. This gives a separate bot identity and automatic token renewal, with extra key management and renewal logic. See [installation authentication](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-as-a-github-app-installation). |
| Fine-grained personal access token | Use a dedicated account if it can get the necessary access under GitHub's token rules. Limit the token to this repository and set an expiration date. This gives a single secret and no token exchange, with manual rotation and a dependency on the account and repository policy. Verify that the account can target this repository and set labels without broadening permissions. If that is unavailable, use a GitHub App. See [fine-grained token limits](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#fine-grained-personal-access-tokens-limitations). |

## 5. Learner experience

Show **Report a problem** to signed-in learners in Alpha 1. Before **Send**, show the category, text, app build, and screen or lesson ID. Keep the text editable until the learner chooses **Send**. The public issue can show an unknown build if the API does not recognize the build. The API refuses an unsafe report without posting it. Include a link to the [privacy note](../legal/alpha-1-privacy-note.md) and a link to the [private security reporting instructions](../../SECURITY.md#report-a-vulnerability).

> Your report goes to GitHub, where anyone can read or copy it. It includes your message, the category, the app version, and the screen or lesson. Do not include names, contact details, passwords, or other private information about anyone. To ask us to delete a report, use the contact address on the privacy page. Other people may keep copies.

If the device is offline, show "Connect to the internet to send this report." Keep the draft in memory while the form is open. Do not store it or queue it for delivery. On reconnect, let the learner choose **Send**. Close the draft when the learner closes the form, signs out, or the account changes. Do not carry it across a page reload.

While sending, disable **Send**. On confirmed success, show "Report sent" with a link to the public issue. Build the link from the fixed repository and the issue number. On a local input error, preserve the draft and explain what to correct. For private text, ask the learner to remove private details. If the session expired, explain that sign-in is required and clear the draft before leaving for sign-in. For a request limit, preserve the draft and let the learner retry with the same ID after the wait. For a confirmed service refusal, preserve the draft and let the learner send it again later.

If the browser loses the connection after sending, say "We could not confirm that your report was sent." Offer a check with the same ID and unchanged fields after reconnect. A check can send the report if there is no receipt and the fields and ID still allow a new create attempt. Label the action **Check or send report**. If the API reports a pending request, keep the same ID for the next check. If the API returns `report_outcome_unknown`, including when the ID expired and the receipt is gone, show the same message. Do not offer a new send for that draft. Ask the learner to check the public issue list before creating a new report.

## 6. Implementation checks

- Test authentication, the origin, the body limit, malformed fields, and report limits, including simultaneous requests.
- Test that account deletion removes receipts without restoring the service-wide allowance. Test both expiry windows with a controlled clock.
- Test a complete example with a public build, a public lesson, and valid text. Inspect the outbound JSON and headers to confirm that the server sends only the listed data. Test markup and user mentions as input. Use a stub GitHub server for automated tests.
- Test each class of blocked private text and verify that it never reaches GitHub or the logs.
- Test repeated IDs, timeouts, a crash after reservation, and a successful response with missing labels. Each ID must cause at most one create attempt, including after an API restart.
- Test that a repeat ID returns the recorded issue number after its lesson leaves the allowlist and after the ID expires while the receipt still exists. Test that an expired ID with no receipt returns `report_outcome_unknown` and makes no GitHub call.
- Test offline editing, reconnect, explicit send, confirmation, and an unknown outcome in the form.
- Before enabling publication, verify the workflow exclusion in section 4 for report creation, assignment, and comments.
