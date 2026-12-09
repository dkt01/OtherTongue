import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AudioTool } from './tool.ts';
import type { Profile } from './tool.ts';

const repo = resolve(fileURLToPath(import.meta.url), '../../../../../');
const usage =
  'Usage: npm run content:audio -- --language <id> (--sync | --request <item>... | --request --replace <old> | --replace <old> --with <new> | --record <batch> --date <YYYY-MM-DD>)';

try {
  const args = process.argv.slice(2);
  if (args[0] !== '--language' || !/^[a-z]{2,3}$/.test(args[1] ?? '')) throw new Error(usage);
  const language = args[1] as string;
  const action = args.slice(2);
  let profile: Profile = { recipe: {}, default_preset: '', presets: {} };
  if (action[0] === '--request') {
    try {
      const source = execFileSync(
        'git',
        ['show', `origin/main:tools/tts/profiles/${language}.json`],
        { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      );
      profile = JSON.parse(source) as Profile;
    } catch {
      throw new Error(
        `No audio profile for ${language} on origin/main. The render workflow bead supplies it.`,
      );
    }
  }
  const tool = new AudioTool(join(repo, 'content'), language, profile);
  if (action.length === 1 && action[0] === '--sync') tool.sync();
  else if (action.length === 3 && action[0] === '--request' && action[1] === '--replace')
    tool.regenerate(action[2] as string);
  else if (
    action[0] === '--request' &&
    action.length > 1 &&
    action.slice(1).every((x) => !x.startsWith('--'))
  )
    tool.request(action.slice(1));
  else if (action.length === 4 && action[0] === '--replace' && action[2] === '--with')
    tool.replace(action[1] as string, action[3] as string);
  else if (action.length === 4 && action[0] === '--record' && action[2] === '--date') {
    for (const line of tool.record(action[1] as string, action[3] as string)) console.log(line);
  } else throw new Error(usage);
  tool.save();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
