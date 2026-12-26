import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ILLUSTRATED_SPELLS } from '../../../src/content/spells/images';

const { spells } = JSON.parse(readFileSync('src/content/srd-5.2/spells.json', 'utf-8')) as {
  spells: { id: string }[];
};

test('every illustration is of a SRD spell', () => {
  const ids = new Set(spells.map(({ id }) => id));
  expect(ILLUSTRATED_SPELLS.filter((id) => !ids.has(id))).toStrictEqual([]);
});

test('every illustration has its file and no file is left over', () => {
  const files = readdirSync('public/spells').sort();
  expect(files).toStrictEqual(ILLUSTRATED_SPELLS.map((id) => `${id}.webp`).sort());
});
