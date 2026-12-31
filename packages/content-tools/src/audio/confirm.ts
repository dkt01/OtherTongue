/**
 * The plan confirmation of a render (ADR-0017 section 1, rule 7, and Amendment 1, rule 3).
 * `render-cli.ts` calls it after it printed the plan and before it renders.
 */

/** Ask one question in the terminal. */
export type Ask = (question: string) => Promise<string>;

/** The value of `--confirm <number of keys>`, or `undefined` with no option. */
export function parseConfirm(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new Error('--confirm takes the number of keys');
  return Number(value);
}

/**
 * Return only if the plan is confirmed: with `stated`, the number of keys that the caller read;
 * with no `stated`, the text that the person types. `ask` is `undefined` with no terminal.
 */
export async function confirmPlan(
  action: string,
  count: number,
  stated: number | undefined,
  ask: Ask | undefined,
): Promise<void> {
  if (count === 0) throw new Error('The plan has no keys. Nothing was rendered.');
  if (stated !== undefined) {
    if (stated !== count)
      throw new Error(`The plan has ${count} keys, not ${stated}. Nothing was rendered.`);
    return;
  }
  if (!ask) throw new Error('Confirm the plan in a terminal, or give --confirm <number of keys>');
  const answer = await ask(`\nRead each text. Then type "${action} ${count}" to continue: `);
  if (answer.trim() !== `${action} ${count}`) throw new Error('Not confirmed');
}
