# Review portal guide

This guide tells how to run a review round through the review portal. A **round** takes one or more batch files from `content/review/` to the reviewers, and takes their answers back into the files.

- The [reviewer quick start](#reviewer-quick-start) is the text that you send to a reviewer.
- The [admin steps](#admin-steps) are for the person who runs the Docker host.

The rules are in the [portal spec](specs/review-portal.md) and [ADR-0016](adr/0016-native-speaker-review-portal.md). Do not write the name or the contact detail of a reviewer in the repository. Use role IDs, for example `ns-1`.

## Reviewer quick start

Send the text from **Sign in** to the end of **Sign out**. Replace `<app address>` with the address of the app. Send the [invite code](deploy.md#make-an-invite-code) in a private message. A reviewer who already has an account does not need a code. In the message with the invite code, give the reviewer a deadline to sign up.

### Sign in

1. Open `<app address>`. If you do not have an account, tap **Create an account** and use your invite code. You must be 18 or older.
2. For a new account: save your recovery codes, tick **I saved these codes** and tap **Continue**. Then tell us your username. Wait until we say that your questions are ready.
3. Open `<app address>/review`. Sign in if the page asks you. Save this address as a bookmark.
4. The first time, the page shows **Before you start**. Read it. Tick the box, then tap **Agree and start**.

If you also learn with the app, use the same account. **Review** and your lessons are two pages of the same app. To open **Review** from the app, tap **You**, then **Settings**, then **Review queue**. **Back to lessons** returns you to your lessons. You can also use the bookmark from step 3. Send your text before you leave the page.

### Answer a question

1. The **Queue** shows your questions as cards. The first card with no answer is open. Tap a card to open or close it.
2. Tap a choice. Most choices save at once. If you see **Save answer**, tap it. For **Other. I will write it.**, or for a question with no choices, write your answer and tap **Send this answer**. You can write in Telugu letters or in English letters.
3. The next card opens by itself. If a card shows **Not sent**, see [On a bad connection](#on-a-bad-connection).

Answer a few cards when it suits you. You do not have to finish in one visit. If you see buttons such as **Set 3**, you have more than one set of questions.

Do not write personal data in your text, for example a name, an address or a phone number.

### Not sure and Skip

- **Not sure**: you do not know the answer. **Skip**: you do not want to answer now.
- Both show **Undo** until you do the next thing.
- A skipped card stays in the list. You can answer it later, until the team collects your answers.

### Change an answer

Tap **My answers**, then **Change** on the card. You can change an answer until the team collects it. After that the card shows **Final**. To correct a final answer, tap **Add a comment** and write what is right.

### On a bad connection

- The portal needs the internet. It does not save answers on your phone.
- If a card shows **Not sent**, keep the page open. When the connection is back, the page sends it again. If the card shows **Try again**, tap it. If the note tells you to change the text, change it and send it again.
- If you close or reload the page, an answer that is not **Sent** is lost. Answer that card again.

### Sign out

1. Check that no card shows **Not sent**.
2. Open `<app address>`. Tap **You**, then **Settings**, then **Sign out**. This also signs you out of **Review**.

### Audio clips

Add this only for an audio set.

- Each clip needs an answer. Choose **Not sure** or **Skip** only when you cannot judge the clip.

## Admin steps

### Before the first round

You need:

- The stack with a release that has the portal ([deploy guide](deploy.md#add-accounts-and-backups-alpha-1)), and [`OT_CONTACT_EMAIL`](configuration.md#api) set.
- A shell on the Docker host. Each `docker exec` command runs on the host. `review:set` and `review:apply` run on your computer. **A review set, an export and the other commands need the Docker host.** No web page does this work.
- A checkout of this repository on your own computer, for `review:set` and `review:apply` ([dev-setup.md](dev-setup.md)).
- A working [daily purge](deploy.md#recurring-review-purge) with a primary operator and a backup operator. Do not start a round before this is done.

You cannot load a set until an account has the reviewer role and the role ID. If you will be away from the host, do these steps before you leave:

1. The reviewer signs up and tells you the username.
2. You [give the role](#1-add-a-reviewer).
3. You [load each set](#2-make-and-load-a-review-set).

While you are away, the backup operator runs the daily purge. Export the answers after you return.

The commands below use `<api container>`. Find its name as for an [invite code](deploy.md#make-an-invite-code). `<postgres container>` is the name from the same command with `service=postgres`.

### 1. Add a reviewer

Do this once for each person.

1. If the role ID is new, add it to `content/reviewers.json` in a PR that you open yourself ([ADR-0008](adr/0008-content-schema.md) section 11, rule 4). Never use a role ID again for another person. Keep the map from person to role ID in a private document, outside git and beads.
2. [Make an invite code](deploy.md#make-an-invite-code), unless the person has an account.
3. The person signs up and tells you the username.
4. [Give the reviewer role](deploy.md#give-and-remove-the-reviewer-role):

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api reviewer grant <username> <role ID>
   ```

### 2. Make and load a review set

A set holds the open rows of one batch file. Each batch file goes into the portal once, and a loaded set cannot change. So check the batch file first. It must be merged and committed.

Do not load an audio set yet. The web app cannot show it (bead OtherTongue-fx8t.33).

1. On your computer:

   ```bash
   npm run review:set -- content/review/<batch file>.md
   ```

   It writes `review-email-out/<batch>-set.json`, where `<batch>` is the name of the batch file without `.md`. Read each warning.
2. Copy the set file to the Docker host.
3. [Load it](deploy.md#load-a-review-set):

   ```sh
   docker exec -i <api container> /usr/local/bin/othertongue-api review load < <batch>-set.json
   ```

4. Tell the reviewer that the questions are ready.

### A round with several reviewers

Each reviewer gets different rows, in a separate batch file with that role ID on the `**Reviewer:**` line ([ADR-0016 Amendment 1](adr/0016-native-speaker-review-portal.md#amendment-1-several-reviewers-split-only)). Do not run `review assign` in a round.

1. One PR adds the batch files. Merge it.
2. Run `review:set` once for each file.
3. Run `review load` once for each set file.
4. Run `review export create` once. The export holds the answers of all sets.
5. Run `review:apply` on that export. It fills all the files. Commit them in one answers PR.
6. When that PR merges, run `review export applied` once. A second PR then adds the evidence.

If a reviewer stops, do these steps in this order:

1. Close their set.
2. Export, apply and merge their answers, as in [step 4](#4-export-and-apply).
3. Then write `-` in each row of their file that is still open. A `-` freezes the row. Merge that change.

After that, another reviewer can get such a row as a new row. Rule A3 of Amendment 1 gives the conditions.

### 3. Check progress

No admin command shows progress. Ask the database. This query only reads:

```sh
docker exec -i <postgres container> psql -U postgres -d othertongue <<'SQL'
SELECT t.batch_number, s.role_id, t.closed_at IS NOT NULL AS closed,
  (SELECT count(*) FROM review_items i WHERE i.set_id = t.id) AS rows,
  (SELECT count(*) FROM review_items i
     WHERE i.set_id = t.id
       AND (EXISTS (SELECT 1 FROM review_exported_marks m
                      WHERE m.assignment_id = s.id AND m.item_id = i.id)
         OR (SELECT a.kind FROM review_answers a
               WHERE a.assignment_id = s.id AND a.item_id = i.id
               ORDER BY a.seq DESC LIMIT 1) <> 'skipped')) AS answered
FROM review_assignments s JOIN review_sets t ON t.id = s.set_id
ORDER BY ltrim(t.batch_number, 'A')::int, s.role_id;
SQL
```

`answered` counts the rows with an answer, or with an answer that an export collected. Before an export, it does not count a row whose newest answer is a skip. After an export, it counts each row that the export holds, also a skipped one.

### 4. Export and apply

An export takes an [audio set](specs/review-portal.md#131-audio-sets-in-the-export) only after you [close](#5-close-and-keep-data) it. Then follow the audio part of [review-email.md](review-email.md#answers-from-the-portal).

1. [Export](deploy.md#export-close-and-purge-a-review). Run the command in a POSIX shell on the Docker host. Use a new file name each time, outside every git work tree:

   ```sh
   (umask 077; docker exec <api container> /usr/local/bin/othertongue-api review export create > <folder>/review-export-<date>.json)
   ```

   Write down the export ID. After this, the reviewer can only add a comment to an exported item. "Nothing to export." means no new answer: delete the empty file.
2. Copy the file to your computer, outside the checkout. Delete the copy on the host.
3. On your computer, on a new branch:

   ```bash
   npm run review:apply -- <path to the export file> --patch
   ```

   Read the report as in [review-email.md](review-email.md#answers-from-the-portal). Then run the command again with `--write` in place of `--patch`.
4. Read `git diff content/review/`. Run `git fetch origin`, `npm run format:check` and `npm run content:validate -- --base origin/main`. Commit the batch files. Open the **answers PR** yourself and merge it. Do not put the export file in git.
5. Record the UTC date of the merge. `gh pr view <number> --json mergedAt` shows it.

   ```sh
   docker exec <api container> /usr/local/bin/othertongue-api review export applied <export ID> --date <YYYY-MM-DD>
   ```

6. Delete the export file.

### 5. Close and keep data

Close a set when it must take no more answers and comments. No command opens it again. The next export still takes its rows. Run the purge right before the close.

```sh
docker exec <api container> /usr/local/bin/othertongue-api review purge
docker exec <api container> /usr/local/bin/othertongue-api review set close <batch number>
```

The purge deletes rows by the [retention rules](specs/review-portal.md#10-retention):

| Data | Deleted |
|---|---|
| Archived answers (answers that an export holds) | 90 days after the answers PR merges. If you do not mark the export applied, 90 days after the export |
| Answers that no export holds, in a closed set | 90 days after the close |
| An older version of an answer, in an open set, not exported | 90 days after a newer answer replaces it |
| Rows of the admin log (`review_audit_events`) | 90 days after the event |
| The record of a voided export | At the next purge run |

Delete the export files on your computer when the answers PR merges. If it never merges, delete them 90 days after the export.

Run the purge each day, also when no round runs ([recurring review purge](deploy.md#recurring-review-purge)).

### When something is wrong

| Problem | What to do |
|---|---|
| The export file is lost or wrong, and you did not apply it | Run `review export void <export ID>`, as in [deploy.md](deploy.md#export-close-and-purge-a-review). Delete the file. Export again. |
| The command says that the export exists but was not printed | The same, with the export ID of the message. |
| Wrong date on `review export applied` | Run the command again with the correct date. |
| You filled the files, the result is wrong, and you did not commit | Run `git restore content/review/`. Then run `review export void`, export again and apply the new file. |
| The result is wrong, you committed or pushed it, and the PR is not merged | Close the PR, if there is one, without a merge. Delete its branch. Start a new branch from `origin/main`. Then run `review export void`, export again and apply the new file. `void` does not work after `review export applied`. |
| A wrong set is loaded | No command removes a set. Close it. Put the question in a new batch file with a new batch number. |
| `review load` refuses the file | The message names the field. A changed file of a loaded batch is refused: use a new batch file. |
| A reviewer made a mistake | Before the export, the reviewer changes the answer. After it, the reviewer adds a comment. `review:apply` lists the comment and writes nothing. Ask the question again in a new batch file. |
| The reviewer sees no questions | Check that the account has the role and the role ID of the `**Reviewer:**` line, and that you loaded the set. |
| The portal does not work | Use [email](#use-email-in-place-of-the-portal). |

### A batch that was sent by email first

A batch that went by email can also go into the portal. The first answer that you apply fills a row. A later one is compared and never written.

1. Send this line to the reviewer: "You can now answer the same questions on the website. If you already answered by email, you do not need to answer them again."
2. To send the questions again by email, run `review:email` as before. Add `--force` only if the question numbers can change, and then use only the new emails.
3. Load the set as in [step 2](#2-make-and-load-a-review-set). Rows that are already filled do not go into the set.
4. If an email reply arrives late, run `review:parse` on it ([review-email.md](review-email.md#steps)). Read **CHECK THESE**. Then put the answers in with `--write`. Do not write `-` in a row that the portal can still collect. A row that already has an answer is listed and not changed. If the two answers differ, decide which is right. To ask again, use a new row of a later batch.

### Use email in place of the portal

[Send the batch by email](review-email.md). It needs no server. Do not load the same rows into the portal later, unless you follow [the steps above](#a-batch-that-was-sent-by-email-first).

### Requests from a reviewer

The [reviewer notice](legal/reviewer-notice.md) gives rights to the reviewer. Answer within 30 days.

**Copy.** Make a file `copy.sql` with the queries of [portal spec section 10.6](specs/review-portal.md#106-copy-for-the-reviewer). Put `'<role ID>'` in place of each `$1`. Put `BEGIN TRANSACTION READ ONLY;` first and `COMMIT;` last. Copy it to the Docker host and run:

```sh
(umask 077; docker exec -i <postgres container> psql -U postgres -d othertongue -v ON_ERROR_STOP=1 < copy.sql > copy.txt)
```

The queries do not return sessions, invite use, progress or problem report receipts. Before you send `copy.txt`, add these data to it. The paragraph after the queries in [section 10.6](specs/review-portal.md#106-copy-for-the-reviewer) gives the sources. For progress and receipts, see "Copy of your data" (point 5 under [Not built yet](legal/alpha-1-privacy-note.md#not-built-yet)) in the Alpha 1 privacy note.

Send `copy.txt` to the reviewer. Then delete `copy.sql` and `copy.txt`.

**Delete.** Do these steps in this order ([ADR-0016](adr/0016-native-speaker-review-portal.md) section 10, rule 4):

1. Find the exports that hold rows of the role ID and are not marked applied, with the query of [spec section 10.5](specs/review-portal.md#105-deletion-before-publication).
2. For each one, look at its answers PR.
   - If the answers are merged into `main`, run `review export applied`.
   - If they are not merged, close the PR without a merge. Delete its branch. Run `review export void`. Then delete the export file.
3. Delete the account. This also deletes the lessons progress of the person.

   ```sh
   docker exec <postgres container> psql -U postgres -d othertongue -c "DELETE FROM users WHERE id = (SELECT user_id FROM reviewer_profiles WHERE role_id = '<role ID>')"
   ```

4. Run `review export create`. The new export holds the answers of the other reviewers only. If you applied a voided file and did not push it, discard that change and apply the new file.

Text that is already on GitHub stays.

**Stop future use.** Run `reviewer revoke <username>`. Apply no more answers of this role ID, also from an export that exists now. Tell the linguist to write no new evidence from rows of this role ID. Record the request and its date in a local bead, not in the repository.
