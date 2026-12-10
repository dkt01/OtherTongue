import { describe, expect, it } from 'vitest';
import { isTeluguVoice } from '../src/lib/player/voice';
import { ITEMS } from './items';
import {
  buildReport,
  pickVoice,
  teluguVoices,
  voiceKey,
  voiceSummary,
  type ReportData,
  type VoiceInfo,
} from './logic';

function voice(name: string, lang: string, extra: Partial<VoiceInfo> = {}): VoiceInfo {
  return { name, lang, localService: true, default: false, voiceURI: name, ...extra };
}

const english = voice('English', 'en-US', { default: true });
const hindi = voice('Hindi', 'hi-IN');
const online = voice('Telugu online', 'te-IN', { localService: false });
const local = voice('Telugu local', 'te-IN');

describe('voice selection', () => {
  it('never returns a voice of another language', () => {
    expect(teluguVoices([english, hindi])).toEqual([]);
    expect(pickVoice([english, hindi], voiceKey(english))).toBeUndefined();
    expect(pickVoice([], '')).toBeUndefined();
  });

  it('uses the rule of the app for a Telugu voice (ADR-0006 D9)', () => {
    const langs = ['te', 'te-IN', 'te_IN', 'TE-in', 'tel', 'tel-IND', 'tet-TL', 'en-IN', ''];
    const voices = langs.map((lang) => voice(lang, lang));
    expect(teluguVoices(voices)).toHaveLength(4);
    expect(new Set(teluguVoices(voices))).toEqual(new Set(voices.filter(isTeluguVoice)));
  });

  it('prefers an on-device voice, because it works offline', () => {
    expect(pickVoice([english, online, local], '')).toBe(local);
  });

  it('prefers te-IN over another Telugu voice', () => {
    const plain = voice('Plain', 'te');
    expect(pickVoice([plain, local], '')).toBe(local);
  });

  it('keeps the voice that the tester selected', () => {
    expect(pickVoice([local, online], voiceKey(online))).toBe(online);
  });
});

describe('voiceSummary', () => {
  it('says clearly whether a Telugu voice exists', () => {
    expect(voiceSummary(true, [english, local])).toBe(
      'Telugu voice found: 1 of 2 voices is Telugu.',
    );
    expect(voiceSummary(true, [english, hindi])).toMatch(/^No Telugu voice on this device/);
    expect(voiceSummary(true, [])).toMatch(/^No Telugu voice: .*no voices/);
    expect(voiceSummary(false, [])).toMatch(/^No Telugu voice: .*cannot speak/);
  });
});

describe('buildReport', () => {
  const data: ReportData = {
    date: new Date(2026, 11, 9, 8, 5),
    installed: true,
    online: false,
    savedForOffline: true,
    userAgent: 'TestBrowser/1.0',
    platform: 'Android 16.0.0',
    typedOsVersion: ' 16 ',
    hasSpeech: true,
    voices: [english, local],
    selectedKey: '',
    items: ITEMS,
    results: new Map([
      ['01', { outcome: 'spoke', voice: 'Telugu local', mode: 'installed app, offline' }],
    ]),
  };

  it('has the browser, OS version, voices, mode and the result of each item', () => {
    const report = buildReport(data);
    expect(report).toContain('Time on this device: 2026-12-09 08:05');
    expect(report).toContain('Mode now: installed app, offline');
    expect(report).toContain('Browser: TestBrowser/1.0');
    expect(report).toContain('OS version from the browser: Android 16.0.0');
    expect(report).toContain('OS version typed by the tester: 16\n');
    expect(report).toContain('- English | lang=en-US | localService=yes | default=yes');
    expect(report).toContain('- Telugu local | lang=te-IN | localService=yes | default=no');
    expect(report).toContain('Telugu voice selected: Telugu local (te-IN)');
    expect(report).toContain('- 01 అమ్మ (amma): spoke [Telugu local; installed app, offline]');
    expect(report).toContain('- 02 నాన్న (nanna): not tried');
    expect(report).toContain('An iPhone or iPad can report an old OS version.');
    expect(report.match(/^- (L\d|\d\d) /gm)).toHaveLength(ITEMS.length);
  });

  it('prints the start-to-end time of an item, to show a silent "spoke"', () => {
    const result = { outcome: 'spoke', voice: 'V', mode: 'browser tab, online', ms: 40 };
    expect(buildReport({ ...data, results: new Map([['01', result]]) })).toContain(
      'spoke [V; browser tab, online; 0.04 s from start to end]',
    );
  });

  it('asks the tester to type the OS version', () => {
    expect(buildReport({ ...data, typedOsVersion: ' ' })).toContain(
      'OS version typed by the tester: not typed. Please type it here:',
    );
  });

  it('says when the browser gives no OS version and there is no Telugu voice', () => {
    const report = buildReport({ ...data, platform: '', voices: [english] });
    expect(report).toContain('OS version from the browser: not given');
    expect(report).toContain('Telugu voice selected: none');
  });
});
