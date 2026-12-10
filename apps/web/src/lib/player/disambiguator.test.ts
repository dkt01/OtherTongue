import { describe, expect, it } from 'vitest';

import { describePath, disambiguator, type KinRule } from './disambiguator';
import { createItems } from './items';
import type { PlayerRecord } from './types';

// Placeholder rules: they test the wording, not Telugu kinship.
const rule = (more: Partial<KinRule> = {}): KinRule => ({
  type: 'kin-rule',
  id: 'te-kin-test',
  paths: ['yB'],
  speaker: 'any',
  rel_age_to_speaker: 'any',
  terms: [{ id: 'te-x' }],
  ...more,
});

describe('describePath', () => {
  it.each([
    ['M', 'your mother'],
    ['yB', 'your younger brother'],
    ['M.eB.D', 'your mother’s older brother’s daughter'],
    ['W.Z', 'your wife’s sister'],
  ])('reads %s as "%s"', (path, words) => expect(describePath(path)).toBe(words));

  it('gives null for a step that it does not know', () => {
    expect(describePath('M.X')).toBeNull();
    expect(describePath('')).toBeNull();
  });

  it.each(['eM', 'yF', 'eS', 'yD', 'eH', 'yW', 'M.eF'])(
    'gives null for %s: only B and Z have an age',
    (path) => expect(describePath(path)).toBeNull(),
  );
});

describe('disambiguator', () => {
  it('shows the register alone for a word that no kin rule uses', () => {
    expect(disambiguator('te-y', 'neutral', [rule()])).toBe('neutral register');
  });

  it('shows the kin path before the register', () => {
    expect(disambiguator('te-x', 'neutral', [rule()])).toBe(
      'Kin term · your younger brother · neutral register',
    );
  });

  it('says the conditions of a rule, and joins two paths', () => {
    const rules = [
      rule({ paths: ['B'], rel_age_to_speaker: 'younger', speaker: 'female' }),
      rule({ paths: ['F.B.S'] }),
    ];
    expect(disambiguator('te-x', undefined, rules)).toBe(
      'Kin term · your brother, younger than you (said by a woman) or your father’s brother’s son',
    );
  });

  it('gives no label to a register that it does not know', () => {
    expect(disambiguator('te-y', 'poetic', [])).toBe('');
    expect(disambiguator('te-x', 'poetic', [rule()])).toBe('Kin term · your younger brother');
    expect(disambiguator('te-y', 'old-fashioned', [])).toBe('old-fashioned register');
  });

  it('is empty with no data', () => {
    expect(disambiguator('te-x', undefined, [])).toBe('');
  });

  it('gives a form the register and kin path of its lexeme', () => {
    const record = {
      type: 'lexeme',
      id: 'te-x',
      script: 'అ',
      romanization_iso15919: 'a',
      romanization_casual: ['a'],
      part_of_speech: 'noun',
      register: 'formal',
      forms: [
        {
          id: 'te-x-short',
          kind: 'short',
          script: 'ఆ',
          romanization_iso15919: 'ā',
          romanization_casual: ['aa'],
        },
      ],
    } as PlayerRecord;
    expect(createItems([record], [rule()]).item('te-x-short').about).toBe(
      'Kin term · your younger brother · formal register',
    );
  });
});
