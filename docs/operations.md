# Operations

This guide is a stub. It has only notes on database migrations, the database backup part and the rate limit alerts. Bead OtherTongue-tqm.1 writes the full runbook.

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

This migration adds the tables of the [review portal](specs/review-portal.md#13-review_sets-review_items-review_assignments-bead-othertongue-fx8t18): the review sets and their items, assignments, answers, comments, export records, exported marks and review audit events.

**A revert deletes every review set, assignment, answer, comment, export record, exported mark and review audit event.** The reviewer accounts, their role IDs and their accepted terms stay. After you apply the migration again, you can load the sets again, but the reviewers must answer again.

Before you revert it, make a backup on the host, as in step 2 of [20261212064350_user_events](#20261212064350_user_events).

## Rate limit alerts

The [rate limits](specs/auth.md#62-limits) of the API write two alerts to its log at `error`. Each one comes at most once in one hour. A restart of the API clears the counters.

| Log message | Meaning | What to do |
|---|---|---|
| `the global sign-up limit is reached; sign-ups are refused` | The API made 20 accounts in one hour and then refused a sign-up. | Look at the `sign_up` lines of the [security log](specs/auth.md#9-security-log). If you did not expect these accounts, check who has your invite codes. Sign-up works again when the oldest account of the 20 is one hour old. |
| `many failed sign-ins in the last hour` | More than 1,000 sign-ins failed in one hour (field `threshold`). This can be password guessing. The alert refuses nothing. The other limits still apply. | Look at the `sign_in_failed` lines of the security log. A `user_id` that comes back often names an account that someone tries to open. |

## Database backups

[Database backups](deploy.md#database-backups) in the deployment guide gives the rules and the setup steps: the key pair, the job on the host, the daily task and the off-site copy.

### Run the restore test

Do this on your own computer, **not on the host**, because it needs the private key. Do it at these times:

- After the setup of the backups.
- Before gate G2.
- After a change to the backup scripts or to the PostgreSQL image.

You need Docker, a POSIX shell (Git Bash on Windows) and a copy of the repository.

1. Copy the newest dump into an empty folder. Take it from the off-site copy, so that you test that copy too.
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

The test must print `restore-test: passed`. It fails in these cases:

- The newest dump is 26 hours old or older.
- The key cannot decrypt the dump.
- The dump does not restore.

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
   docker build -t othertongue-backup-age:local infra/backup
   ```

3. Run the job once: `"$JOB/backup.sh"`. It must print `backup: wrote` and a file name.

### Backup errors

| Error | What to do |
|---|---|
| `... is missing, is a link, has another owner or an ACL, or its group or others can write it` | Check the file or folder that the line names. Root must own it. Remove write access for its group and for others, and remove any ACL. |
| `the backup folder is missing` | Check that the file system is mounted. Check `OT_BACKUP_DIR`. |
| `cannot write the backup folder` | Check that the file system has free space and is not read-only. |
| `pg_dump failed` | Check that the PostgreSQL container runs and that `OT_BACKUP_CONTAINER` is its name. A redeploy can change the name. |
| `age failed` | Check the public key. If Docker says that it has no such image, build it again. |
| `cannot delete the old dump` | Check that the file system is not read-only. Check the file that the line names. |
| `OT_BACKUP_AGE_RECIPIENT holds a private key` | Remove the key from the host. Make a new key pair, because this one is not safe now. |

### Not written yet

Bead OtherTongue-tqm.1 adds these parts:

- A restore into the live database after a loss. Before the restore, it must check that the dump is authentic. After the restore, it must delete again the accounts that the restore brings back.
- The full restore drill (gate G6).
