// Device voice check page (bead OtherTongue-6l7.176). Not part of the learner app.
// It sends no data: it makes no request of its own, and index.html blocks them (connect-src).
import { isInstalled } from '../src/lib/events/persist';
import { ITEMS, type Item } from './items';
import {
  buildReport,
  modeText,
  pickVoice,
  teluguVoices,
  voiceKey,
  voiceSummary,
  type ItemResult,
} from './logic';
import { saveOffline } from './offline';
import { OUTCOME, speak, type Speaking } from './speak';

// Chromium only. TypeScript has no type for it.
interface UserAgentData {
  platform: string;
  getHighEntropyValues(hints: string[]): Promise<{ platformVersion?: string }>;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No element #${id}`);
  return element as T;
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  attributes: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

const synth: SpeechSynthesis | undefined =
  'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
    ? window.speechSynthesis
    : undefined;

const voiceStatus = byId('voice-status');
const voiceSelect = byId<HTMLSelectElement>('voice-select');
const speakStatus = byId('speak-status');
const results = new Map<string, ItemResult>();
const resultCells = new Map<string, HTMLElement>();

let platform = '';
let savedForOffline = false;
// True while the browser can still be loading its voice list.
let waitingForVoices = synth !== undefined;
let run = 0;
let current: { speaking: Speaking; item: Item } | undefined;

const mode = () => modeText(isInstalled(), navigator.onLine);

/** Writes to a live region. The empty step makes a screen reader read a repeated message. */
function announce(region: HTMLElement, text: string) {
  region.textContent = '';
  requestAnimationFrame(() => (region.textContent = text));
}

function showMode() {
  byId('mode').textContent = `Mode: ${mode()}.`;
}

function showVoices() {
  const voices = synth?.getVoices() ?? [];
  const telugu = teluguVoices(voices);
  const summary =
    waitingForVoices && voices.length === 0
      ? 'Looking for voices…'
      : voiceSummary(synth !== undefined, voices);
  // Do not repeat the same announcement each time the browser reports its voices again.
  if (voiceStatus.textContent !== summary) voiceStatus.textContent = summary;

  const selected = pickVoice(voices, voiceSelect.value);
  voiceSelect.replaceChildren(
    ...telugu.map((v) =>
      make('option', `${v.name} (${v.lang}, ${v.localService ? 'on device' : 'online'})`, {
        value: voiceKey(v),
      }),
    ),
  );
  if (selected) voiceSelect.value = voiceKey(selected);
  byId('voice-choice').hidden = telugu.length === 0;

  byId('voice-count').textContent = `All voices on this device (${voices.length})`;
  byId('voice-rows').replaceChildren(
    ...[...telugu, ...voices.filter((v) => !telugu.includes(v))].map((v) => {
      const row = make('tr');
      row.append(
        make('th', v.name, { scope: 'row' }),
        make('td', v.lang),
        make('td', v.localService ? 'yes' : 'no'),
        make('td', v.default ? 'yes' : 'no'),
        make('td', telugu.includes(v) ? 'yes' : 'no'),
      );
      return row;
    }),
  );
}

/** Some browsers load the list late, and some never send `voiceschanged`. So also poll. */
function lookForVoices() {
  if (!synth) return showVoices();
  waitingForVoices = true;
  let tries = 0;
  const poll = () => {
    tries += 1;
    if (synth.getVoices().length > 0 || tries >= 10) waitingForVoices = false;
    showVoices();
    if (waitingForVoices) setTimeout(poll, 500);
  };
  poll();
}

/** The result line of an item. It is not a live region, so a screen reader stays quiet. */
function showResult(item: Item, text = results.get(item.id)?.outcome ?? 'not tried') {
  const cell = resultCells.get(item.id);
  if (cell) cell.textContent = `Result: ${text}`;
}

function record(item: Item, outcome: string, voice: string, ms?: number) {
  results.set(item.id, { outcome, voice, mode: mode(), ms });
  showResult(item);
}

function stopSpeaking() {
  run += 1;
  if (!current) return;
  current.speaking.stop();
  showResult(current.item);
  current = undefined;
}

/** Calls the voice before its first `await`: iOS speaks only directly after a tap. */
async function speakItem(item: Item): Promise<string> {
  // Read the list again: a voice can be removed after the page loaded.
  const voice = synth && pickVoice(synth.getVoices(), voiceSelect.value);
  if (!synth || !voice) {
    record(item, OUTCOME.noVoice, '');
    showVoices();
    return OUTCOME.noVoice;
  }
  // No announcement here: a screen reader would talk over the voice under test.
  speakStatus.textContent = '';
  const speaking = speak(synth, voice, item.te);
  current = { speaking, item };
  showResult(item, 'speaking…');
  const outcome = await speaking.done;
  // A stop is not a test result: keep what the item had before.
  if (outcome !== OUTCOME.stopped) record(item, outcome, voice.name, speaking.durationMs());
  return outcome;
}

const NOTHING_SPOKEN = 'No Telugu voice. Nothing was spoken.';

async function speakOne(item: Item) {
  stopSpeaking();
  const mine = run;
  const outcome = await speakItem(item);
  if (mine !== run) return;
  announce(
    speakStatus,
    outcome === OUTCOME.noVoice ? NOTHING_SPOKEN : `Item ${item.id}: ${outcome}.`,
  );
}

async function speakAll() {
  stopSpeaking();
  const mine = run;
  if (!synth || !pickVoice(synth.getVoices(), voiceSelect.value)) {
    for (const item of ITEMS) record(item, OUTCOME.noVoice, '');
    showVoices();
    announce(speakStatus, NOTHING_SPOKEN);
    return;
  }
  let spoken = 0;
  for (const item of ITEMS) {
    const outcome = await speakItem(item);
    if (mine !== run) return;
    if (outcome === OUTCOME.spoke) spoken += 1;
  }
  announce(speakStatus, `Done. The browser spoke ${spoken} of ${ITEMS.length} items.`);
}

function showItems() {
  const lists = { letter: byId('letters'), word: byId('words'), line: byId('lines') };
  for (const item of ITEMS) {
    const entry = make('li');
    const text = make('p');
    text.append(
      make('strong', item.id),
      ' ',
      make('span', item.te, { lang: 'te' }),
      ' ',
      make('span', item.roman, { lang: 'te-Latn' }),
      ` – ${item.en}`,
    );
    const button = make('button', 'Speak', { type: 'button' });
    button.append(make('span', ` item ${item.id}: ${item.en}`, { class: 'visually-hidden' }));
    button.addEventListener('click', () => void speakOne(item));
    const result = make('span', 'Result: not tried', { 'data-item': item.id });
    resultCells.set(item.id, result);
    entry.append(text, button, ' ', result);
    lists[item.kind].append(entry);
  }
}

async function copyReport() {
  const text = buildReport({
    date: new Date(),
    installed: isInstalled(),
    online: navigator.onLine,
    savedForOffline,
    userAgent: navigator.userAgent,
    platform,
    typedOsVersion: byId<HTMLInputElement>('os-version').value,
    hasSpeech: synth !== undefined,
    voices: synth?.getVoices() ?? [],
    selectedKey: voiceSelect.value,
    items: ITEMS,
    results,
  });
  const area = byId<HTMLTextAreaElement>('report');
  area.value = text;
  byId('report-box').hidden = false;
  const status = byId('copy-status');
  try {
    await navigator.clipboard.writeText(text);
    announce(status, 'Report copied.');
  } catch {
    area.focus();
    area.select();
    announce(status, 'Could not copy. The report is selected below. Copy it by hand.');
  }
}

function saveForOffline() {
  const show = (saved: boolean) => {
    savedForOffline = saved;
    byId('offline-status').textContent = saved
      ? 'Saved for offline use. This page now opens in airplane mode.'
      : 'Could not save this page for offline use. Connect to the internet and reload.';
  };
  // No service worker support, for example in some private windows.
  if (!('serviceWorker' in navigator)) return show(false);
  saveOffline(navigator.serviceWorker, show);
}

async function readPlatform() {
  const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
  if (!data) return;
  try {
    const { platformVersion } = await data.getHighEntropyValues(['platformVersion']);
    platform = `${data.platform} ${platformVersion ?? ''}`.trim();
  } catch {
    platform = data.platform;
  }
}

showItems();
showMode();
lookForVoices();
synth?.addEventListener?.('voiceschanged', showVoices);
window.addEventListener('online', showMode);
window.addEventListener('offline', showMode);
byId('check-voices').addEventListener('click', () => {
  // Clear, then answer in the next frame, so that a screen reader reads the same text again.
  voiceStatus.textContent = '';
  requestAnimationFrame(lookForVoices);
});
byId('speak-all').addEventListener('click', () => void speakAll());
byId('stop').addEventListener('click', () => {
  stopSpeaking();
  // Also clears an utterance that the browser still holds.
  synth?.cancel();
  announce(speakStatus, 'Stopped.');
});
byId('copy').addEventListener('click', () => void copyReport());
saveForOffline();
void readPlatform();
