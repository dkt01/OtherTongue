/** The options of run.ts. All other arguments go to Playwright. */
export function parseArgs(args: string[]) {
  let base = 'origin/main';
  let print = false;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--print') print = true;
    else if (args[i] === '--base') {
      const value = args[++i];
      if (!value || value.startsWith('-'))
        throw new Error('--base needs a ref, such as origin/main');
      base = value;
    } else rest.push(args[i]!);
  }
  return { base, print, rest };
}
