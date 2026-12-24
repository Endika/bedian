import { describe, expect, test } from 'vitest';
import {
  BEAT_MS,
  type BoardTown,
  chatterAt,
  QUIET_TOWN,
  withFaces,
} from '../../../src/application/ambient/chatter';

const TOKENS = [
  { id: 't-orco', ambientScript: null },
  { id: 't-marea', ambientScript: 'marea' },
  { id: 't-odo', ambientScript: 'odo' },
];
const TOWN: BoardTown = {
  people: [
    { id: 'marea', portrait: 'gente-pescador', lines: ['¡Trucha!', '¡Fresca!'] },
    { id: 'odo', portrait: null, lines: ['El mar…'] },
  ],
  talks: [
    [
      { who: 'odo', text: '¿Me das?' },
      { who: 'marea', text: 'No.' },
    ],
    [
      { who: 'marea', text: '¿Barres?' },
      { who: 'odo', text: 'Ya voy.' },
    ],
  ],
};
/** What is heard beat by beat along some rounds of five. */
const heard = (rounds: number, town = TOWN, tokens = TOKENS) =>
  Array.from(
    { length: rounds * 5 },
    (_, beat) => chatterAt(beat * BEAT_MS + 10, town, tokens)?.text,
  );
const silence = (beats: number) => Array(beats).fill(undefined);

describe('what the people of a place say', () => {
  test('is a talk, then somebody alone, and over again, with a silence after each', () => {
    expect(heard(8)).toStrictEqual([
      ...['¿Me das?', 'No.', ...silence(3)],
      ...['¡Trucha!', ...silence(4)],
      ...['¿Barres?', 'Ya voy.', ...silence(3)],
      ...['¡Fresca!', ...silence(4)],
      ...['¿Me das?', 'No.', ...silence(3)],
      ...['El mar…', ...silence(4)],
      ...['¿Barres?', 'Ya voy.', ...silence(3)],
      ...['¡Trucha!', ...silence(4)],
    ]);
  });

  test('is said by their token, once in each beat', () => {
    expect(chatterAt(BEAT_MS, TOWN, TOKENS)).toStrictEqual({
      key: 'town:1',
      speaker: { token: 't-marea' },
      text: 'No.',
    });
    expect(chatterAt(2 * BEAT_MS - 1, TOWN, TOKENS)?.key).toBe('town:1');
  });

  test('is only talks when nobody speaks alone, and only that when nobody talks', () => {
    expect(heard(2, { ...TOWN, people: [] })[5]).toBe('¿Me das?');
    expect(heard(1, { ...TOWN, talks: [] })[0]).toBe('¡Trucha!');
  });

  test('is nothing for who is not on the board, nor where there is nobody', () => {
    expect(heard(1, TOWN, TOKENS.slice(0, 2))).toStrictEqual([undefined, 'No.', ...silence(3)]);
    expect(heard(2, QUIET_TOWN)).toStrictEqual(silence(10));
  });
});

test('their tokens wear their faces, and the others the one they had', () => {
  const faced = TOKENS.map((token) => ({ ...token, defaultPortrait: 'lobo' }));
  expect(withFaces(faced, TOWN).map(({ defaultPortrait }) => defaultPortrait)).toStrictEqual([
    'lobo',
    'gente-pescador',
    'lobo',
  ]);
});
