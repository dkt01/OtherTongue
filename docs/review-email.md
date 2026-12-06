# Send a review batch by email

This page tells the human how to send a review batch to the native speaker (role ID `ns-1`) as an email. It also tells how to put her reply back into the batch file.

The batch files are in `content/review/`. The rules for them are in [ADR-0008](adr/0008-content-schema.md) section 10 (batch file rules).

## Who does what

- The human runs the two commands, sends the email, and commits the answers.
- An agent PR must not fill answer cells in `content/review/` (ADR-0008 H12, hard rule 7 in [factory.md](factory.md)). The parse command writes to a batch file only with `--write`. Only the human uses `--write`.
- Do not put the name, email address or other contact detail of the speaker in the repository. Use the role ID `ns-1`. Keep her address in your own mail app.

## Steps

1. **Make the emails.**

   ```bash
   npm run review:email -- content/review/2026-12-06-batch2.md
   ```

   The command takes the open rows (rows with no answer). It makes one email for about 30 minutes of work. A long batch gives several emails. To change the time, add `--max-minutes 20`. The files go to `review-email-out/`. This folder is ignored by git. Each email has a `.txt` file and a `.html` file.

2. **Send the email.** Open the `.txt` file. Copy all the text. Paste it into a new message in your mail app. The first line (`Subject: ...`) is the subject. Send one email at a time. Send it from your own mail account.

   The email is plain text first. Phone mail apps open HTML attachments badly. The `.html` file is a small copy for a case where you want to paste formatted text. It has one column, large type, no scripts and no images.

3. **Get the reply.** The speaker presses Reply and writes lines such as `3: yes` or `5: it is కొడుకు`. She can also write `skip` or `not sure`. She can write the row ID (`B2-01b: yes`) in place of the number. A range such as `4-6: ok` is also read.

4. **Save the reply.** Copy her reply text into a file outside `content/`, for example `review-email-out/reply-1.txt`. Quoted lines that start with `>` are fine.

5. **Read the reply.** Use the same batch file, in the same state, that you used in step 1. The numbers are the positions of the open rows in the file.

   ```bash
   npm run review:parse -- content/review/2026-12-06-batch2.md review-email-out/reply-1.txt --patch
   ```

   The command prints:
   - a table of row ID and proposed answer,
   - the rows that have no answer,
   - answers for rows that are not in the file, or are already answered,
   - the lines that it cannot read.

   It changes nothing. With `--patch` it also prints a unified patch.

6. **Check the proposal.** Read each line against the reply. The words `ok`, `yes` and `correct` become `correct` or `yes`. `skip` becomes `skipped`. `not sure` stays `not sure`. Other text, including Telugu, is copied as she wrote it. Fix any mistake by hand. Ask her again about the lines that the command cannot read.

7. **Put the answers in the file.** Use one of these:
   - Run the same command with `--write` in place of `--patch`. It fills the answer cells. Then run `git diff content/review/` and check the change.
   - Or save the patch to a file and run `git apply`.

8. **Commit.** Run `npm run format:check` and `npm run content:validate`. Then commit the batch file in a PR that you open yourself. The PR must fill every answer cell of every open row of the file (batch file rule 7). If a row has no answer, ask her again, or write `skipped` yourself only if the batch text says that a skipped row is allowed.

## Limits

- A row that has an answer is frozen. The parser does not change it.
- The parser reads the first answer column of a row (a header that contains the word "your").
- A line of the reply that is not an answer, for example "Thanks!", is listed as unreadable. This is normal.

## Future work

Later, after the hosting is set up, a hosted mobile page can replace the email. It will have tap buttons and audio, and the page will save the answers. The email stays until then.
