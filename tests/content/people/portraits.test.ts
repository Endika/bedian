import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { COVER_PORTRAITS } from '../../../src/content/people/coverPortraits';
import { PEOPLE_PORTRAITS } from '../../../src/content/people/portraits';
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
