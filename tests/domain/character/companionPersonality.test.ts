import { describe, expect, test } from 'vitest';
import {
  COMPANION_PERSONALITY_FIELDS,
  MAX_COMPANION_TEXT,
  parseCompanionPersonality,
  sheetPersonality,
} from '../../../src/domain/character/companionPersonality';

const GOOD = {
  traits: 'Gruñona.',
  ideals: 'Cuidar.',
  bonds: 'Su templo.',
  flaws: 'Desconfía.',
  fears: 'El mar.',
  groupLine: 'Protege al grupo.',
};

test('a personality has these six texts', () => {
  expect(COMPANION_PERSONALITY_FIELDS).toStrictEqual([
    'traits',
    'ideals',
    'bonds',
    'flaws',
    'fears',
    'groupLine',
  ]);
  expect(MAX_COMPANION_TEXT).toBe(280);
});

describe('reading a personality', () => {
  test('keeps six clean texts as they are', () => {
    expect(parseCompanionPersonality(GOOD)).toStrictEqual({ ok: true, personality: GOOD });
  });

  test('leaves out the fields it does not know', () => {
    expect(parseCompanionPersonality({ ...GOOD, secret: 'x' })).toStrictEqual({
      ok: true,
      personality: GOOD,
    });
  });

  test('cleans every text: tabs and new lines are spaces, what cannot be stored goes, the spaces around go', () => {
    const read = parseCompanionPersonality({
      ...GOOD,
      traits: '  Gruñona\ty\nseca\u0000‮ ',
    });
    expect(read).toStrictEqual({ ok: true, personality: { ...GOOD, traits: 'Gruñona y seca' } });
  });

  test('takes a text of the longest length, counted as the sheet counts it', () => {
    const text = '🐉'.repeat(MAX_COMPANION_TEXT / 2);
    expect(parseCompanionPersonality({ ...GOOD, fears: text })).toMatchObject({
      ok: true,
      personality: { fears: text },
    });
  });

  test('refuses a text of characters that count double that is over the limit', () => {
    expect(
      parseCompanionPersonality({ ...GOOD, fears: '🐉'.repeat(MAX_COMPANION_TEXT / 2 + 1) }),
    ).toStrictEqual({ ok: false, issues: [{ path: 'personality.fears', reason: 'too_long' }] });
  });

  test('refuses a text that is one character too long', () => {
    expect(
      parseCompanionPersonality({ ...GOOD, fears: 'a'.repeat(MAX_COMPANION_TEXT + 1) }),
    ).toStrictEqual({
      ok: false,
      issues: [{ path: 'personality.fears', reason: 'too_long' }],
    });
  });

  test.each([
    ['not text', 3, 'not_text'],
    ['missing', undefined, 'not_text'],
    ['empty', '', 'too_short'],
    ['blank', ' \n\t ', 'too_short'],
    ['only what cannot be stored', '\u0000', 'too_short'],
  ])('refuses a text that is %s', (_name, value, reason) => {
    expect(parseCompanionPersonality({ ...GOOD, bonds: value })).toStrictEqual({
      ok: false,
      issues: [{ path: 'personality.bonds', reason }],
    });
  });

  test('reports every text that is wrong, in the order of the fields', () => {
    expect(parseCompanionPersonality({ ...GOOD, fears: '', traits: 1 })).toStrictEqual({
      ok: false,
      issues: [
        { path: 'personality.traits', reason: 'not_text' },
        { path: 'personality.fears', reason: 'too_short' },
      ],
    });
  });

  test.each([null, [], 'texto', 3])('refuses %j, and says all six are missing', (value) => {
    const read = parseCompanionPersonality(value);
    expect(read).toMatchObject({ ok: false });
    expect(read.ok ? [] : read.issues.map(({ path }) => path)).toStrictEqual(
      COMPANION_PERSONALITY_FIELDS.map((field) => `personality.${field}`),
    );
  });
});

describe('the personality in the sheet', () => {
  test('puts the fears with the flaws and the line about the group in the relationships', () => {
    expect(sheetPersonality(GOOD)).toStrictEqual({
      traits: 'Gruñona.',
      ideals: 'Cuidar.',
      bonds: 'Su templo.',
      flaws: 'Desconfía. Miedos: El mar.',
      relationships: 'Protege al grupo.',
    });
  });

  test('fits the longest the sheet takes, with the longest flaw and fear', () => {
    const longest = 'a'.repeat(MAX_COMPANION_TEXT);
    expect(
      [...sheetPersonality({ ...GOOD, flaws: longest, fears: longest }).flaws].length,
    ).toBeLessThanOrEqual(600);
  });
});
