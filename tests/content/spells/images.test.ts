import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ILLUSTRATED_SPELLS } from '../../../src/content/spells/images';

const { spells } = JSON.parse(readFileSync('src/content/srd-5.2/spells.json', 'utf-8')) as {
  spells: { id: string }[];
};

test('every SRD spell has an illustration, and nothing else has', () => {
  expect([...ILLUSTRATED_SPELLS].sort()).toStrictEqual(spells.map(({ id }) => id).sort());
});

test('every illustration has its file and no file is left over', () => {
  const files = readdirSync('public/spells').sort();
  expect(files).toStrictEqual(ILLUSTRATED_SPELLS.map((id) => `${id}.webp`).sort());
});
