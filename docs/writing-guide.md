# Writing guide

All project docs, ADRs, bead text, PR text and agent prompts use **Simplified Technical English** (based on ASD-STE100). The goal: a reader (human or agent) understands each sentence the first time, with only one possible meaning.

Agents: the `asd-ste100` skill has the full rules. Use it for long or important text.

## Core rules

1. **Short sentences.** Instructions: 20 words or fewer. Descriptions: 25 words or fewer.
2. **One instruction in each sentence.** Write two sentences, not "do X and then Y".
3. **Active voice.** "The API rejects the request", not "The request is rejected".
4. **Imperative for instructions.** "Run the tests." Not "You should run the tests" or "Tests should be run".
5. **Simple, common words with one meaning.** "Use", not "utilize". "Start", not "initiate". "Make sure" or "check", not "ensure that".
6. **Same word for the same thing.** If you call it a "content pack", do not also call it a "bundle".
7. **No vague words.** Avoid "might", "should probably", "etc.", "and so on", "various", "some". Give the list or the number.
8. **Put the condition first.** "If the build fails, read the log." Not "Read the log if the build fails."
9. **Notes and warnings are separate** from the steps and come before the step they apply to.
10. **Tables and lists** are better than long paragraphs for options, steps and comparisons.

## Examples

| Do not write | Write |
|---|---|
| It should be ensured that migrations are run prior to deployment. | Run the migrations before you deploy. |
| The user might possibly want to switch to beta, etc. | The user can switch between the stable and beta versions. |
| Utilize the generated client in order to facilitate type safety. | Use the generated client. It keeps the types correct. |
| Click Save and then close the dialog and refresh. | Click **Save**. Close the dialog. Refresh the page. |

## Exceptions

- User-facing text in the app can be warmer and more natural, but it must stay short and clear. Adults are the audience: do not be childish.
- Quoted Telugu, code, commands, file names and error messages stay exactly as they are.
- Legal text follows the legal-privacy agent's advice, in plain language.
