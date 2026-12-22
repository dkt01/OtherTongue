# Send a review batch by email

This page tells the human how to send a review batch to the native speaker (role ID `ns-1`) as an email. It also tells how to put her reply back into the batch file, and how to put [answers from the review portal](#answers-from-the-portal) into it.

The batch files are in `content/review/`. The [content-batch skill](../.claude/skills/content-batch/SKILL.md) tells how to write one. The rules for them are in [ADR-0008](adr/0008-content-schema.md) section 10 (batch file rules). The tools handle text batches with one answer column. They refuse audio batches (`**Batch:** A<n>`) and tables with more than one answer column (exit code 2). For audio batches, use the [audio review bundle](building.md#audio-review-bundle). `review:apply` also fills an audio batch from a [portal export](#answers-from-the-portal).

## Email or portal

Use the [review portal](review-portal.md) when the app runs and the reviewer has an account with the reviewer role. It saves each answer, so a reviewer can answer a few questions at a time. Use email when the app is not available, or when the reviewer prefers it. The portal commands need the Docker host, so email is also the path when you cannot reach the host.

A batch can go both ways. The first answer that you apply fills a row. A later answer for that row is listed and not written. If the two differ, decide which is right. To ask again, use a new row of a later batch. See [A batch that was sent by email first](review-portal.md#a-batch-that-was-sent-by-email-first).

## Portal tables

A table with the `Category` and `Choices` columns ([ADR-0008](adr/0008-content-schema.md) section 13, Amendment 2) works by email too.

- `review:email` shows the choices of a row as a list, numbered `(1)`, `(2)` and so on. It does not show the category. The email asks her to write the words of her choice, not its number, and says that she can copy them. It shows an example line for `other:`, and one for `no:` if a choice is `no`.
- A choice is plain NFC text, with no Markdown mark (`*`, a backtick or `[`). The email shows it as it is in the file. The validator refuses other choices, so run it before you send the email.
- `review:email` and `review:parse` refuse a batch that has a row of the category `vulgar` or `audio` (exit code 2).
- `review:parse` reads the reply as for any table. It does not check the answer against the choices, and it does not change it (except `skip`). For example, `Yes`, `ok` or `2` stays as she wrote it.
- A filled cell of a row with choices must be canonical (rule P5). It holds one of these texts:
  - a choice, exactly as written;
  - `other: <her text>`;
  - `no: <her reason>`, only if `no` is a choice;
  - `not sure`, `skipped` or `-`.
- So before you commit, edit each cell that has another form. Keep her words in the text after `other: ` or `no: `. Then run `git fetch origin` and `npm run content:validate -- --base origin/main`. The validator lists each cell that is not canonical.
- A row that is already filled, by email or from the portal, is listed as already answered and is not changed (rule P10).

## Who does what

- The human runs the review commands, sends the email, and commits the answers.
- Only the human runs `review:apply` with `--write` ([ADR-0008](adr/0008-content-schema.md) Amendment 2, rule P7).
- An agent PR must not fill answer cells in `content/review/` (hard rule 7 in [factory.md](factory.md); ADR-0008 H12 and the intro of section 10: the batch answers are the proof behind evidence, so the human writes them). The parse command writes to a batch file only with `--write`. Only the human uses `--write`. The command refuses to write when the environment variable `CLAUDECODE` is set (an agent session).
- Do not put the name, email address or other contact detail of the speaker in the repository. Use the role ID `ns-1`. Keep her address in your own mail app.
- Her reply files can show her address in the quote header. Save them only in `review-email-out/` (git ignores that folder). Never in `content/` or anywhere git tracks.

## Steps

1. **Make the emails.**

   ```bash
   npm run review:email -- content/review/2026-12-06-batch2.md
   ```

   The command takes the open rows (rows with no answer). It makes one email for each 30 minutes of her time (the tool estimates the time from the number of words). A long batch gives several emails ("parts"). To change the time, add `--max-minutes 20`. The files go to `review-email-out/`: for each part a `.txt` file and a `.html` file, and one **map file** `<batch>-map.json`.

   The email has the prose of the batch file (the intro, the order of the parts, the short codes, the text under each heading). Bold text becomes CAPS. Rows are numbered `Question 1`, `Question 2` and so on. The numbers continue over the parts. The email has no row IDs.

   **Keep the map file.** It says which number is which row ID, and it has a hash of the batch file. `review:parse` needs it. If you run `review:email` again and the numbers would change, the command refuses unless you add `--force`, because the emails that you sent use the old numbers.

2. **Send the email.** Open the `.txt` file. The first line (`Subject: ...`) is the subject, for example `Telugu review, batch 2, part 1 of 3`: put it in the subject field of your mail app. Copy the rest (from `Hello,` to the end) into the body. Send one part at a time. Send it from your own mail account.

   The `.html` file is a copy for a case where you want formatted text: open it in a browser, select all, copy, and paste it into the body (with the subject typed by hand). It has one column, a Telugu font stack, large Telugu type, no scripts and no images. Phone mail apps open attached HTML badly, so send the text as the body, not as an attachment.

3. **Get the reply.** The speaker presses Reply and writes lines such as `3: yes` or `5: it is కొడుకు`. She can write `skip` or `not sure`. The separator can be `:`, `)`, `.` or ` - `; a bare space is not enough. She can write the row ID (`B2-01c: x`) in place of the number. A range such as `4-6: ok` is also read. Telugu digits and the full-width colon are read. A line that follows an answer line without a blank line is joined to that answer. The parser ignores every line that starts with `>` (quoted text) and everything after an `On ... wrote:` header or a `--` signature line.

4. **Save the reply.** Copy her reply text into `review-email-out/`, for example `review-email-out/reply-1.txt` (see "Who does what" about her address in the quote header).

5. **Read the reply.** Use the batch file and the map of step 1. By default the command looks for `review-email-out/<batch>-map.json`. Add `--map <file>` for another map.

   ```bash
   npm run review:parse -- content/review/2026-12-06-batch2.md review-email-out/reply-1.txt --patch
   ```

   The numbers come from the map. They are never counted again, so the numbers stay right after you wrote part 1, or ran the command twice. The command prints:
   - a table of number, row ID and proposed answer,
   - **CHECK THESE**: unsure answers (`not sure`, `I don't know`, an answer that ends in `?`, or the Telugu words for "I do not know"), a plain `yes` or `ok` to a question with "or", and answers that spanned several lines,
   - the rows that are still open with no answer in the parts she answered,
   - numbers or IDs that match no row, rows that are **already answered** (not changed), and rows answered twice,
   - the lines that it cannot read,
   - table rows that have no row ID (the tool never fills them).

   It changes nothing. With `--patch` it also prints a unified patch.

6. **Check the proposal.** The answer text is her text. The tool changes only `skip` to `skipped`. It does not turn `ok` into `correct`: the batch file keeps what she wrote (ADR-0008 H12, transcribe without change). Read each line against the reply, and read the CHECK THESE list twice. Ask her again about the lines that the command cannot read.

7. **Put the answers in the file.** Use one of these:
   - Run the same command with `--write` in place of `--patch`. It fills the answer cells, only of rows that are open. Then run `git diff content/review/` and check the change. `--write` refuses when there are unreadable lines or rows answered twice (fix the reply file first), when the batch file has uncommitted changes (commit them first, or add `--force`), and when `CLAUDECODE` is set.
   - Or save the patch to a file and run `git apply`.

8. **Commit.** Run `git fetch origin`. Then run `npm run format:check` and `npm run content:validate -- --base origin/main`. Then commit the batch file in a PR that you open yourself.
   - For a row that she did not answer, write `-` in the answer cell (ADR-0008 section 10, batch file rule 4). A row with a `-` is not answered, so it cannot back evidence. If she wrote `skip`, the tool already writes `skipped`, but rule 4 does not count `skipped` as an answer: the row stays unanswered, like a row with `-`, and cannot back evidence. For a row that she did not mention at all, write `-`, not `skipped`.
   - A text batch can be committed one part at a time. Fill only the rows of the part she answered. The rows of the other parts stay open. (Batch file rule 7 asks for every open row at once only for audio batches.)
   - After you commit part 1, read the reply to part 2 with the same map. Rows with an answer are reported as already answered and are never changed.

## Answers from the portal

The review portal gives the answers as an export file ([portal spec](specs/review-portal.md) section 4). `npm run review:apply` puts them into the batch files that the export names. The rules are [ADR-0008](adr/0008-content-schema.md) section 13, Amendment 2.

The export holds answer text. So keep it outside every git repository and name it `review-export-<date>.json` (git also ignores that name). The command refuses a file in any git work tree. Run it in your checkout, on a branch that has the batch files.

1. **Read the export.**

   ```bash
   npm run review:apply -- ../review-export-2026-12-20.json --patch
   ```

   For each batch file, the command prints:
   - the cells that it can fill, as row ID and cell,
   - **CHECK THESE**, with the reason for each line,
   - the rows of the review set that are still open and have no answer from the role ID of the `**Reviewer:**` line,
   - a warning when the batch file changed after the set was made.

   It changes nothing. With `--patch` it also prints a unified patch.

   For an audio batch, the command fills all four answer cells of every row, or writes nothing for that batch and says why ([portal spec](specs/review-portal.md#132-apply) section 13.2). CHECK THESE lists forked answers. It also lists a group that has two or more approves. The report prints a `--record` command with the date of `review set close`. Run that command after step 3. Then commit the batch file and the changed entries in one PR.

2. **Check the proposal.** Read each free text: it can name a person or a place. CHECK THESE has these lines:

   | Line | In the file | What you do |
   |---|---|---|
   | `not sure`, `other: ...`, `no: ...` or free text | Filled | Read it |
   | The row already has an answer (for example from an email reply). The line says if the two answers agree. | Not changed | If they differ, decide which answer is right. To ask again, use a new row of a later batch |
   | A comment. The reviewer wrote it after an export, for example to correct an answer. | Never written | The same |
   | The question changed after the set was made | Not filled | Ask again in a new batch file |
   | Two devices or tabs gave different answers (fork) | Not filled | Ask the reviewer. Then fill the cell by hand or leave it open |
   | The role ID is not the one on the `**Reviewer:**` line | Not filled | Nothing. A second reviewer needs a batch file with that role ID |
   | More than one answer for one row in the export | Not filled | The same as for a fork |
   | The tool cannot read the batch file of the set | Not filled | Run `git fetch`, then run the command again |
   | No such row, a row that was not in the set, or a cell that is not canonical | Not filled | Find the cause |

3. **Put the answers in the files.** Run the command with `--write` in place of `--patch`. It fills open rows only, and writes `|` as `\|`. A skipped row gets `skipped`, so it is frozen: to ask again, use a new row. The command refuses when `CLAUDECODE` is set ([ADR-0008](adr/0008-content-schema.md) Amendment 2, rule P7). It also refuses when a batch file that it has to change has uncommitted changes. There is no `--force`.

4. **Commit.** Read `git diff content/review/`. Then do step 8 of [Steps](#steps). Do not write `-` in a row that the portal can still collect: a `-` freezes the row.

5. **Delete the export file** when the answers PR merges, or 90 days after the export if the answers never merge. After the merge, record the UTC date of the merge with the admin command ([portal spec](specs/review-portal.md) section 9.4):

   ```bash
   docker exec <api container> /usr/local/bin/othertongue-api review export applied <export ID> --date <YYYY-MM-DD>
   ```

## Limits

- A row that has an answer is frozen. The parser does not change it.
- The tool fills the only answer column of a row (a header that contains the word "your"). A table with two such columns is refused. This tool does not fill an audio batch from an email reply. Fill it from a portal export, or by hand.
- Words in a batch's prose such as "Cases B2-01b to B2-01i" or "see B2-03" are copied as they are. They do not match the numbers `Question 1`, `Question 2`, and so on. The row IDs in the prose stay in the email.
- A line of the reply that is not an answer, for example "Thanks!", is listed as unreadable. This is normal, but `--write` stops until you remove such a line from the reply file. A line under an answer line (for example "Thanks, Amma") is joined to that answer and listed under CHECK THESE as an answer that spans several lines. `--write` stops for that too, and for numbers that match no row, until you fix the reply file or add `--force`. A line that starts with a digit or a row ID is never joined. A clock time such as `8:45 pm` is unreadable. `4:` alone on a line starts an answer, and the next line is its text.

## Future work

The pilot (bead OtherTongue-fx8t.30) decides whether email stays as a fallback.
