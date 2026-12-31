# Operations

This guide is a stub. It has only upgrade notes, notes on database migrations, the database backup part, the audio mirror and audio release parts, the review data purge, the certificate monitor, the rate limit alerts and a leaked pack signing key. Bead OtherTongue-tqm.1 writes the full runbook.

## Upgrade notes

### The contact address setting has a new name

The setting is now [`OT_CONTACT_EMAIL`](configuration.md#api). The API does not read the earlier contact setting for reviewers.

- **Before you upgrade:** rename the earlier setting to `OT_CONTACT_EMAIL` in `stack.env` ([deployment step 11](deploy.md#start-the-stack)) and in the Portainer stack environment. If you do not, the address disappears and `reviewer grant` refuses to run.
- **To roll back to a release from before this change:** set both settings. Also use the `infra/compose.yaml` of that release, because the newer file passes only `OT_CONTACT_EMAIL` to the API.

## Database migrations

The API applies the pending migrations at each start. To go back to an older API, follow [Roll back to an older API](building.md#roll-back-to-an-older-api). The notes below say what a revert deletes.

### 20261212064350_user_events

This migration adds the [event sync](specs/sync.md) log: the table `user_events` and the column `users.event_seq`.

**A revert deletes the synced events of every user.** A device removes an event from its outbox after the server stores it, so the devices do not send these events again.

Before you revert it:

1. Stop the API, so that no new event arrives.
2. Make a backup on the host: run the backup job (`"$JOB/backup.sh"`, [Database backups](deploy.md#database-backups)). It must print `backup: wrote` and a file name.
3. Copy that dump to a folder that only root can read. The daily job keeps only the newest dump of each day, so it can delete this one. Delete your copy at the latest 183 days after the date in its name.

The steps to restore into the live database are not written yet (bead OtherTongue-tqm.1).

A device that synced before the revert keeps its cursor. The server numbers new events from 1 again, so that device does not get the new events until the numbers pass its cursor (bead OtherTongue-heuf).

### 20261212151112_email_tokens

This migration adds the table `email_tokens` for the links of [email verification and password reset](specs/auth.md#510-password-reset-by-email).

**A revert drops the table and every open verification and reset link.** A link that was already mailed does not work after it, also when you apply the migration again. The user asks for a new link. A link works for 30 minutes only, so the loss is small. Accounts and verified addresses stay.

### 20261212215821_recovery_codes

This migration adds the table `recovery_codes`: the hashes of the [recovery codes](specs/auth.md#56-recovery-codes) of each account.

**A revert drops the table and every unused recovery code.** The codes that users saved do not work after it, also when you apply the migration again. Accounts, passwords and sessions stay. After you apply the migration again, a user who can sign in can make a new set with the current password. A user who forgot the password can [reset it by email](specs/auth.md#510-password-reset-by-email), if the account has a verified address. Other users who forgot the password cannot sign in again.

Before you revert it, make a backup on the host, as in step 2 of [20261212064350_user_events](#20261212064350_user_events).

### 20261213010030_review_sets

This migration adds the [review portal](specs/review-portal.md#13-review_sets-review_items-review_assignments-bead-othertongue-fx8t18) tables: sets, items, assignments, answers, comments, export records, exported marks and audit events.

**A revert deletes every review set, assignment, answer, comment, export record, exported mark and review audit event.** The reviewer accounts, their role IDs and their accepted terms stay. After you apply the migration again, you can load the sets again, but the reviewers must answer again.

Before you revert it, make a backup on the host, as in step 2 of [20261212064350_user_events](#20261212064350_user_events).

### 20261216000102_review_audio

This migration adds [audio review](specs/review-portal.md#13-audio-items): the table `review_clips`, the columns of an audio answer and the bars of a set.

**A revert deletes every audio set, with its assignment, answers and exported marks.** Text sets stay. Close and export every audio set first ([deploy.md](deploy.md#export-close-and-purge-a-review)), and apply the export with `npm run review:apply`. After you apply the migration again, you can load the sets again.

Before you revert it, make a backup on the host, as in step 2 of [20261212064350_user_events](#20261212064350_user_events).

### 20261222170000_problem_reports

This migration adds the [problem report](specs/problem-report.md#2-limits-and-duplicate-prevention) tables: `report_receipts` and `report_attempts`. They hold no report text.

**A revert drops the receipts and the quota entries.** After it, a repeated submission ID can create a second issue, and the report limits start from zero. If you can turn reports on again later, turn submission off first. Keep the tables for at least 25 hours and 5 minutes after that:

1. Remove the three `OT_GITHUB_APP_*` values from `stack.env`, and from the Portainer stack environment if you use Portainer ([Turn on problem reports](deploy.md#turn-on-problem-reports)).
2. Start the stack again (`otc up -d`, or **Update the stack**).
3. Check that the API log (`otc logs api`) shows `problem reports are off`.
4. Wait 25 hours and 5 minutes. Then revert the migration.

## Rate limit alerts

The [rate limits](specs/auth.md#62-limits) of the API write two alerts to its log at `error`. Each one comes at most once in one hour. A restart of the API clears the counters.

| Log message | Meaning | What to do |
|---|---|---|
| `the global sign-up limit is reached; sign-ups are refused` | The API made 20 accounts in one hour and then refused a sign-up. | Look at the `sign_up` lines of the [security log](specs/auth.md#9-security-log). If you did not expect these accounts, check who has your invite codes. Sign-up works again when the oldest account of the 20 is one hour old. |
| `many failed sign-ins in the last hour` | More than 1,000 sign-ins failed in one hour (field `threshold`). This can be password guessing. The alert refuses nothing. The other limits still apply. | Look at the `sign_in_failed` lines of the security log. A `user_id` that comes back often names an account that someone tries to open. |

## Leaked pack signing key

If a private key that signs content packs leaked, or may have leaked, revoke it at once. Follow [Rotate or revoke a key](building.md#rotate-or-revoke-a-key).

## Database backups

[Database backups](deploy.md#database-backups) in the deployment guide gives the rules and the setup steps: the key pair, the job on the host, the daily task and the off-site copy. The off-site dumps are in Dropbox, in the folder `Apps/<app name>/dumps`.

### Run the restore test

Do this on your own computer, **not on the host**, because it needs the private key. Do it at these times:

- After the setup of the backups.
- Before gate G2.
- After a change to the backup scripts or to the PostgreSQL image.

You need Docker, a POSIX shell (Git Bash on Windows) and a copy of the repository.

1. Copy the newest dump into an empty folder. Take it from the off-site copy, so that you test that copy too ([step 8 of the off-site setup](deploy.md#off-site-copy-steps)).
2. In the copy of the repository, build the `age` image:

   ```sh
   docker build -t othertongue-backup-age:local infra/backup
   ```

3. Copy the private key from one of its safe places to the file `~/.othertongue/backup.key`. Only you may read the file.
4. Run:

   ```sh
   sh infra/backup/restore-test.sh /path/to/folder-with-the-dump ~/.othertongue/backup.key
   ```

5. Delete the key file: `rm ~/.othertongue/backup.key`. Keep the two copies in their safe places.
6. Delete the folder with the downloaded dumps, and empty the recycle bin. No job deletes these copies.

The test must print `restore-test: passed`. It fails in these cases:

- The folder with dumps has no dump.
- The newest dump is 26 hours old or older.
- The newest dump has a date more than 5 minutes in the future.
- The key cannot decrypt the dump.
- The dump does not restore.
- The folder with dumps, the key, PostgreSQL image or temporary folder is missing or unavailable.
- The scratch PostgreSQL container or database does not start.
- The scratch database, role or migration checks fail.

The test restores into a new PostgreSQL container with no network, and removes the container at the end. It does not touch the live database.

A dump holds the accounts that existed on its date. So a restore into the live database brings back accounts that users deleted after that date.

### Update the backup job

After a change in `infra/backup/`, do these steps on the host as root. Use a copy of the repository at the version that you deploy.

1. Set `JOB` to the absolute path of the job folder:

   ```sh
   JOB=/replace/with/absolute/path/to/backup-job
   ```

2. Copy the scripts and build the image. Do not overwrite `backup.env`.

   ```sh
   install -o root -g root -m 0700 infra/backup/backup.sh "$JOB/backup.sh"
   install -o root -g root -m 0600 infra/backup/lib.sh "$JOB/lib.sh"
   install -o root -g root -m 0700 infra/backup/offsite.sh "$JOB/offsite.sh"
   docker build -t othertongue-backup-age:local infra/backup
   docker pull "$(sed -n 's/^image=${OT_OFFSITE_RCLONE_IMAGE:-\(.*\)}$/\1/p' infra/backup/offsite.sh)"
   ```

3. Run the job once: `"$JOB/offsite.sh"`. It must print `backup: wrote` and a file name, then `offsite: the off-site copy has`. If you did not set up the off-site copy yet, run `"$JOB/backup.sh"` in place of `"$JOB/offsite.sh"`.

### Backup errors

| Error | What to do |
|---|---|
| `usage: backup.sh [--prune]` | Run the command in [Database backups](deploy.md#database-backups). |
| `run the script with its absolute path` | Use an absolute path. |
| `OT_BACKUP_DIR must be an absolute path` | Set an absolute backup folder path. |
| `cannot read the host clock` | Check the host clock and the date command. |
| `has a date more than 5 minutes in the future` | The message names the dump. If the clock is wrong, correct it and run the job again. If the clock is right, a person decides what to do with that dump, then moves it out of the backup folder. Then run the job and the restore test. |
| `the newest dump is more than 183 days old` | The job deleted nothing and made no dump. Do these steps. 1. Compare the host clock with a trusted source. If it is wrong, correct it, run the job again and stop. Do not delete any dump. 2. If the clock is right, delete every dump more than 183 days old except the newest. 3. Move the newest dump to a folder that only root can read, outside off-site copies and snapshots. 4. Run the job, then the restore test. 5. After the restore test prints `restore-test: passed`, delete the moved copy. |
| `... is missing, is a link, has another owner or an ACL, or its group or others can write it` | Check the file or folder that the line names. Root must own it. Remove write access for its group and for others, and remove any ACL. |
| `the backup folder is missing` | Check that the file system is mounted. Check `OT_BACKUP_DIR`. |
| `cannot write the backup folder` | Check that the file system has free space and is not read-only. |
| `pg_dump failed` | Check that the PostgreSQL container runs and that `OT_BACKUP_CONTAINER` is its name. A redeploy can change the name. |
| `age failed` | Check the public key. If Docker says that it has no such image, build it again. |
| `cannot delete the old dump` | Check that the file system is not read-only. Check the file that the line names. |
| `OT_BACKUP_AGE_RECIPIENT holds a private key` | Remove the key from the host. Make a new key pair, because this one is not safe now. |
| `OT_BACKUP_CONTAINER must be a container name` | Set the container name in `backup.env`. |
| `OT_BACKUP_AGE_RECIPIENT must be one public age key` | Set one public age key in `backup.env`. |
| `cannot make a temporary folder` | Check the temporary file system and its free space. |
| `the output is not an age file` | Check the age image and its output. |
| `cannot apply the 183-day limit` | Check the preceding error and the backup folder. |
| `cannot apply the retention rule` | Check the preceding error and the backup folder. |

### Off-site copy errors

A line that starts with `backup: error:` comes from `backup.sh`: use the table above.

| Error | What to do |
|---|---|
| `the backup failed; nothing was copied` | Read the `backup: error:` line before it. |
| `rclone.conf is missing` or `... is a link, has another owner ...` | Check the folder `rclone` and its file. Root must own them. Remove write access for their group and for others. |
| `there is no encrypted dump to copy` | Check the backup folder and the host clock. |
| `is not an age file; it was not copied` | A file in the backup folder is damaged or is not a dump. Find where it came from. Move it out of the backup folder. |
| `is a link; it was not copied` | The job copies no link. Find where the link came from. Remove it from the backup folder. |
| `a file with a dump name is a link or is not encrypted` | Read the line before it that names the file. |
| `OT_OFFSITE_REMOTE must be an rclone remote and folder` | Set `OT_OFFSITE_REMOTE` in `backup.env` to a remote and a folder, or remove the line. |
| `OT_OFFSITE_MAX_DELETE must be a whole number` | Set a whole number in `backup.env`, or remove the line. |
| `cannot read the host clock` | Check the host clock and the date command. |
| `the copy failed` | Read the rclone lines. `No such image`: pull the image again. `invalid_grant` or `expired_access_token`: get a new token ([steps 2, 3 and 5](deploy.md#off-site-copy-steps)). `insufficient_space`: free space in Dropbox. `invalid_scope`: correct the permissions of the Dropbox app, select **Submit**, and get a new token. `immutable`: an off-site file differs from the local file with the same name. Do not replace it; find out why. |
| `cannot list the off-site copy` and `cannot delete ... off-site` | Read the rclone lines. Check the network, the token and the app permissions. |
| `is not in the off-site copy` | Run the job again. If it fails again, look in the app folder. |
| `more than the limit` | Nothing was deleted. This occurs after the job did not run for a long time, or if the backup folder is new or lost files. Compare the backup folder with the app folder. If the deletions are right, add `OT_OFFSITE_MAX_DELETE=<that number>` to `backup.env`, run the job once, and remove the line. If the backup folder lost files, copy them back first. |

### A leaked rclone.conf

A person who has `rclone.conf` can read, change and delete the app folder. The dumps stay encrypted.

1. In the Dropbox [App Console](https://www.dropbox.com/developers/apps), delete the app, or disconnect it in the settings of your Dropbox account.
2. Compare the dumps in the app folder with the dumps in the backup folder. Do not restore an off-site dump that differs, or that you cannot match: it can be false.
3. Make a new app and a new token ([steps 1, 2, 3 and 5](deploy.md#off-site-copy-steps)). Run the job once. It copies the dumps to the new app folder.
4. Delete the dumps in the old app folder, then use **Delete permanently** in **Deleted files**.

## Certificate monitor

The workflow `.github/workflows/cert-monitor.yml` runs once each day on a GitHub runner, outside the home network (ADR-0005 section 4; ADR-0013 section 1). It runs `scripts/cert-monitor.mjs`. It needs no account and costs nothing.

| Step | What it checks | It fails when |
|---|---|---|
| New certificates in the CT logs | The [SSLMate Certificate Transparency search](https://sslmate.com/help/reference/ct_search_api_v1) lists the unexpired certificates of `othertongue.net` and its subdomains. | A certificate is in the list that no earlier run reported. Also when the search fails or shows no certificate. |
| End date of the served certificate | A TLS connection to `app.othertongue.net` over IPv4. | The certificate has 14 days or fewer left or is not valid, or the host does not answer. |

The log of a run is public. The script prints no address of the host.

The reported certificates are in the Actions cache (`ct-seen-`). If GitHub deletes the cache, the next run reports each unexpired certificate again. A certificate that an earlier run reported does not fail a later run.

### Set up the alerts

Do these steps once, in this order, after the workflow is on `main`:

1. On GitHub, open **Settings** of your user account, then **Notifications**, then **Actions**. Turn on email for failed workflows.
2. GitHub sends the mail of a scheduled run to the user who last changed its `cron` line. Check that this is you. If it is not, change the minute in the `cron` line yourself.
3. In the repository, open **Actions**, **Certificate monitor**, **Run workflow**. This first run **fails** and lists each unexpired certificate. Check that you expect each one.
4. Run it again. It must pass.

### Test the alert

A staging certificate does not test the monitor, because it is not in the production CT logs. Use one production certificate. Let's Encrypt limits the certificates for one name in one week. So do this test only once.

Add the [CAA records](deploy.md#the-acme-account-and-caa) first. Do the test only when both of these are true:

- The last production certificate is at least 8 hours old.
- The TTL of the CAA record (1 hour) passed after the last change of the record.

Let's Encrypt keeps a domain check and can use it again. For about 7 hours after the check, it does not read CAA again. A forced certificate then succeeds with a wrong `accounturi`. The wait of 8 hours includes a margin. When the wait is over, the test also shows that CAA allows your account.

1. On the host, define the `acme` function ([Certificate (ACME client)](deploy.md#certificate-acme-client)). Then run `acme run --rm --no-deps client run --renew-force`.
2. Run `"$JOB/renew-cert.sh"`. It publishes the new certificate and reloads the proxy.
3. After 15 minutes, run the workflow by hand. It must fail and list the new certificate. If it passes, the search does not have the certificate yet. The search can cache answers, so this can take some hours. Run the workflow again later.
4. Check that the mail about the failed run arrived. The mail of a manual run goes to the user who started it.

### When a run fails

| Line in the log | What to do |
|---|---|
| `ALERT: ... new certificate(s)`, and the [job log](deploy.md#logs-and-errors) of the certificate job shows a renewal at that time | The certificate is expected. Do nothing. A normal renewal causes this alert about every 60 days. |
| `ALERT: ... new certificate(s)`, and the certificate is not ours | Check the CAA records, the DNS records and the deSEC tokens. [Replace the deSEC tokens](deploy.md#make-the-tokens-again). Report it to Let's Encrypt. |
| `ALERT: ... new certificate(s)`, and our certificate key may be exposed | Follow [If the key may have leaked](deploy.md#if-the-key-may-have-leaked). These steps revoke our certificate. |
| `ALERT: ... new certificate(s)`, and our ACME account key may be exposed | Follow [If the account key may have leaked](deploy.md#if-the-account-key-may-have-leaked). |
| `ALERT: the certificate of ... ends on` | The daily job did not renew. Read the [job log](deploy.md#logs-and-errors) and check the scheduled task. |
| `FAIL: no valid certificate from` | From outside the home network, open `https://app.othertongue.net`. The host or the home connection can be down, or the proxy serves a wrong certificate. |
| `FAIL: the certificate search failed` | The search service did not answer. Run the workflow again later. `HTTP 429` is the request limit, which GitHub runners share. If it comes often, make a free SSLMate account, make an API key, and add it as the repository secret `CERTSPOTTER_API_KEY`. |
| `FAIL: the certificate search shows no certificate` | The app host has a certificate, so the answer is wrong. Run the workflow again later. If it stays, file a bead. |
| `FAIL: the certificate search gave an answer in an unknown format` | Run the workflow again later. If it stays, the search API changed. File a bead to change the script. |
| `FAIL: the certificate search gave too many pages` | The search shows many more certificates than we expect, or its paging changed. Check the certificates of `othertongue.net` in a CT log search, for example `https://crt.sh`. File a bead. |

GitHub turns off scheduled workflows after 60 days with no repository activity. Then no run and no alert happens. If work on the repository stops, open **Actions** and turn the workflow on again.

## Not written yet

Bead OtherTongue-tqm.1 adds these parts:

- A restore into the live database after a loss. Before the restore, it must check that the dump is authentic. After the restore, it must delete again the accounts that the restore brings back.
- The full restore drill (gate G6).

## Review data purge

The review portal deletes old data only when the admin runs a command. Run it each day. [Recurring review purge](deploy.md#recurring-review-purge) gives the owners, the checks and the steps for a missed or failed run.

## Audio releases

Each import makes one immutable GitHub release with the tag `audio-<language>-<YYYYMMDD>-<n>`, and a `content/audio/<language>/stores/<tag>.json` that lists it ([building.md](building.md#audio-import)). In an audio render bead, an agent makes the draft pre-release and uploads the files ([ADR-0017 Amendment 1](adr/0017-render-audio-on-a-local-machine.md#amendment-1-agents-render-audio-and-make-the-draft-pre-release)). It can delete only its own draft. Only the human publishes a release and deletes a published one. No job deletes one. The human can delete an orphan release that no `stores/` file names.

Only the human does a restore, a takedown and a mirror run. An agent does not upload files for them.

The workflow `Audio store check` runs each week. If it fails, its log names the `stores/` file and the asset. GitHub turns off scheduled workflows after 60 days with no repository activity. Then run it by hand from the Actions tab.

### Restore a lost release

Use a clean checkout of the newest `origin/main`, and the files of the mirror or of the off-host copy. Run `npm ci` first.

```sh
npm run content:audio-import -- restore --language te --tag <old tag> --from <mirror folder> --out <new folder>
```

The command checks each file of the old `stores/` file (name, size, SHA-256 and format), copies it to the new folder and prints the commands. The human does the draft, upload, `compare`, publish and `published` steps in the printed order, outside an agent session. The new release is also a pre-release. [Audio import](building.md#audio-import) explains each step. Then, in a branch:

```sh
npm run content:audio-import -- apply --out <new folder> --into <checkout of the branch>
```

It adds the new `stores/` file and sets `replaced_by` in the old one. Open the PR, merge it and run the mirror. The entries do not change, so approvals stay valid.

### Take down audio

Only for abusive or unlawful content ([ADR-0017](adr/0017-render-audio-on-a-local-machine.md) section 6, rule 5). The list takes every file of an entry: its master and each rendition. A value can never leave the list, so check each one.

Do steps 1 to 3, in this order, for each release that a `stores/` file names and that holds a listed file. Then do step 4. Delete an orphan release that holds a listed file at once.

1. Publish the other files in a new release. Run `restore` as above, with `--without <sha256>` once for each value. The human does the draft, upload, `compare`, publish and `published` steps, as for a restore. Do not run `apply` yet. If all files of the release are listed, skip this step.
2. Merge one PR that does all of this:
   - Run `apply` for the folder of step 1. If you skipped step 1, keep the old `stores/` file.
   - Add the values to `content/audio/<language>/takedowns.json`: `{"language_id": "te", "takedowns": [...]}`, sorted, in the canonical form.
   - Remove the taken-down keys from the `audio` list of each holder, and remove their requests from `requests.json`. Abandon an open audio batch that names a listed file.
3. Delete the old release: `gh release delete <old tag>`.
4. Delete the listed files from the mirror folder. Delete them from the off-host copy where the backup tool allows it.

For an urgent removal, do step 3 first. The weekly check and each pack build that needs that release fail until the PR of step 2 merges.

A takedown removes no text from the git history. For personal data, follow GitHub Docs, "Removing sensitive data from a repository".

## Audio mirror

The audio mirror is the second copy of the audio releases on the deployment host. [deploy.md](deploy.md#audio-mirror) gives the rules and the setup steps.

### Run the mirror

Run it after each merged import PR and each merged restore PR. Review of an import can start only after this run. Do these steps as root:

```sh
JOB=/replace/with/absolute/path/to/audio-mirror-job
docker compose -f "$JOB/compose.yaml" run --rm mirror
```

The last line gives the commit of `main`, the files in place, the new downloads and the errors. The run passed if it shows `0 errors` and the command exits with status 0. You can run it again at any time: it checks each file that it has, and downloads only a missing or damaged one. It never deletes a mirrored file.

Start only one mirror run at a time. A run removes the `.partial-` files at its start, also those of another run that is still active.

To check every file in the folder with no network access to GitHub, run:

```sh
docker compose -f "$JOB/compose.yaml" run --rm mirror --check /mirror
```

It checks that each file matches its name.

### Restore test of one file

This test proves that the off-host copy gives back a good file. Do it after the first mirror run that copies a real import, and after a change to the copy step. With no audio release there is no file to test. Do it on your own computer, with Node and a copy of the repository.

1. Copy one file from the off-host copy into an empty folder.
2. In the copy of the repository, run:

   ```sh
   node infra/audio-mirror/mirror.mjs --check /path/to/that/folder
   ```

It must print `checked 1 files, 0 bad`. It fails if the file does not match its name, or if the folder is empty.

If a file is lost from the mirror and its release exists, run the mirror. It downloads the file from the release.

If a release is lost, make a new release from the files of the mirror or of the off-host copy. See [Restore a lost release](#restore-a-lost-release).

### Taken-down files

The mirror reads each `content/audio/<language_id>/takedowns.json` on `main`. It never downloads a listed value. It does not delete a file. If the mirror folder holds a listed file, each run prints `<name> is taken down. Delete it by hand.` and exits with an error. Delete that file from the mirror folder and from the off-host copy. See [Take down audio](#take-down-audio).

### Update the mirror job

After a change in `infra/audio-mirror/`, copy `compose.yaml` and `mirror.mjs` to the job folder again, with the `install` commands of [Set up the audio mirror](deploy.md#set-up-the-audio-mirror). Do not overwrite `.env`. Then run the mirror once.

### Mirror errors

The job prints a line for each problem. One bad file does not stop the others. A bad takedown list stops the run before any download.

| Error | What to do |
|---|---|
| `HTTP 403` or `HTTP 429` from `api.github.com` | GitHub limits calls with no sign-in to 60 each hour. A run uses 2. Wait one hour. |
| `HTTP 404` from a release download | The release or the file is gone. Check the release on GitHub. If it is lost, [restore it](#restore-a-lost-release). |
| `the download does not match its size and SHA-256`, or `more than ... bytes` | Run the mirror again. If the error stays, the release does not match its `stores/` file. Stop and tell the human. |
| A line that starts with `content/audio/`, or `bad asset` | The file on `main` is not correct. Fix it with a PR. |
| `the file list of main is not complete` | The repository is too large for one file list. Make a bead. |
| `<name> is taken down. Delete it by hand.` | See [Taken-down files](#taken-down-files). |
| `EACCES` | Check that UID 10003 owns the mirror folder. |
| Docker reports that a bind source path does not exist | Check `OT_AUDIO_MIRROR_DIR` in `.env` and that the file system is mounted. |
