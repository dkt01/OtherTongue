// Pure logic of the device voice check page. No DOM, so Vitest can test it.
import { isTeluguVoice } from '../src/lib/player/voice';
import { ITEMS_VERSION, type Item } from './items';

export interface VoiceInfo {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
  voiceURI: string;
}

/**
 * The Telugu voices, best first: on-device voices (they work offline), then India, then the
 * browser default. A voice of another language is never in the result.
 */
export function teluguVoices<V extends VoiceInfo>(voices: readonly V[]): V[] {
  const rank = (v: V) =>
    (v.localService ? 4 : 0) + (/[-_]IN/i.test(v.lang) ? 2 : 0) + (v.default ? 1 : 0);
  return voices.filter(isTeluguVoice).sort((a, b) => rank(b) - rank(a));
}

export function voiceKey(v: VoiceInfo): string {
  return JSON.stringify([v.voiceURI, v.name, v.lang]);
}

/** The Telugu voice that the tester selected, else the best one, else nothing. */
export function pickVoice<V extends VoiceInfo>(
  voices: readonly V[],
  selectedKey: string,
): V | undefined {
  const telugu = teluguVoices(voices);
  return telugu.find((v) => voiceKey(v) === selectedKey) ?? telugu[0];
}

export function modeText(installed: boolean, online: boolean): string {
  return `${installed ? 'installed app' : 'browser tab'}, ${online ? 'online' : 'offline'}`;
}

export interface ItemResult {
  outcome: string;
  voice: string;
  mode: string;
  /** Time from the start event to the end event of the browser. */
  ms?: number | undefined;
}

export interface ReportData {
  date: Date;
  installed: boolean;
  online: boolean;
  savedForOffline: boolean;
  userAgent: string;
  platform: string;
  typedOsVersion: string;
  hasSpeech: boolean;
  voices: readonly VoiceInfo[];
  selectedKey: string;
  items: readonly Item[];
  results: ReadonlyMap<string, ItemResult>;
}

const yesNo = (value: boolean) => (value ? 'yes' : 'no');
const two = (n: number) => String(n).padStart(2, '0');

/** The date and time on the phone, not UTC: a person reads the report. */
function localTime(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A very short time can mean that the browser made no sound. */
function duration(ms: number | undefined): string {
  return ms === undefined ? '' : `${(ms / 1000).toFixed(2)} s from start to end`;
}

export function voiceSummary(hasSpeech: boolean, voices: readonly VoiceInfo[]): string {
  if (!hasSpeech) return 'No Telugu voice: this browser cannot speak text.';
  const count = teluguVoices(voices).length;
  if (count > 0) {
    return `Telugu voice found: ${count} of ${voices.length} voices ${count === 1 ? 'is' : 'are'} Telugu.`;
  }
  if (voices.length === 0) return 'No Telugu voice: this browser lists no voices.';
  return `No Telugu voice on this device. It has ${voices.length} voices for other languages. This page does not use them.`;
}

export function buildReport(data: ReportData): string {
  const chosen = pickVoice(data.voices, data.selectedKey);
  return [
    `Other Tongue device voice report (item list ${ITEMS_VERSION})`,
    `Time on this device: ${localTime(data.date)}`,
    `Mode now: ${modeText(data.installed, data.online)}`,
    `Saved for offline use: ${yesNo(data.savedForOffline)}`,
    `Browser: ${data.userAgent}`,
    `OS version from the browser: ${data.platform || 'not given (see the Browser line)'}`,
    `OS version typed by the tester: ${data.typedOsVersion.trim() || 'not typed. Please type it here:'}`,
    'An iPhone or iPad can report an old OS version. The typed version is the correct one.',
    voiceSummary(data.hasSpeech, data.voices),
    `Telugu voice selected: ${chosen ? `${chosen.name} (${chosen.lang})` : 'none'}`,
    '',
    `Voices (${data.voices.length}):`,
    ...data.voices.map(
      (v) =>
        `- ${v.name} | lang=${v.lang} | localService=${yesNo(v.localService)} | default=${yesNo(v.default)}`,
    ),
    '',
    'Items:',
    ...data.items.map((item) => {
      const result = data.results.get(item.id);
      const detail = result
        ? `${result.outcome} [${[result.voice, result.mode, duration(result.ms)].filter(Boolean).join('; ')}]`
        : 'not tried';
      return `- ${item.id} ${item.te} (${item.roman}): ${detail}`;
    }),
    '',
    'Tester notes (write here):',
    '- Did you hear Telugu?',
    '- Usual score from 1 to 5 (5 is correct and natural):',
    '- Worst items:',
    '- Did you download a voice? Steps and size:',
  ].join('\n');
}
