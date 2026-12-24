import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { COVER_PORTRAITS } from '../../../src/content/people/coverPortraits';
import { givenPortraitOf, PEOPLE_PORTRAITS } from '../../../src/domain/board/peoplePortraits';
import { STOCK_PORTRAITS } from '../../../src/domain/character/defaultPortrait';

test('the stock portraits are the files there are, each one once', () => {
  const files = readdirSync('public/portraits').map((file) => file.replace('.webp', ''));
  const known = [...PEOPLE_PORTRAITS.map(({ id }) => id), ...STOCK_PORTRAITS];
  expect(known.sort()).toStrictEqual(files.sort());
});

test('a disguise shows a person, an adventurer or an illustrated creature', () => {
  const taken = ['gente-nina', 'orco-nb-sagrado', 'creature:goblin-warrior'];
  expect(taken.filter((name) => !COVER_PORTRAITS.has(name))).toStrictEqual([]);
  const refused = ['nina', 'goblin-warrior', 'creature:gente-nina', 'creature:nobody', ''];
  expect(refused.filter((name) => COVER_PORTRAITS.has(name))).toStrictEqual([]);
});

test('every portrait of a person says what it shows, each in its own words', () => {
  const names = PEOPLE_PORTRAITS.map(({ name }) => name);
  expect(names.every((name) => /^[A-ZÁÉÍÓÚÑ]/.test(name))).toBe(true);
  expect(new Set(names).size).toBe(names.length);
});

test('only the portrait of a person is one a token is given', () => {
  expect(givenPortraitOf('gente-nina')).toBe('gente-nina');
  expect(['orco-nb-sagrado', 'creature:orc', '', null].map(givenPortraitOf)).toStrictEqual([
    null,
    null,
    null,
    null,
  ]);
});
