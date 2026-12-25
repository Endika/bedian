import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ILLUSTRATED_MAGIC_ITEMS } from '../../../src/content/magic-items/images';

const { magicItems } = JSON.parse(
  readFileSync('src/content/srd-5.2/magic-items.json', 'utf-8'),
) as { magicItems: { id: string }[] };

test('every SRD magic item has an illustration, with its file, and no file is left over', () => {
  const illustrated = [...ILLUSTRATED_MAGIC_ITEMS].sort();
  expect(illustrated).toStrictEqual(magicItems.map(({ id }) => id).sort());
  expect(
    readdirSync('public/magic-items')
      .map((file) => file.replace('.webp', ''))
      .sort(),
  ).toStrictEqual(illustrated);
});
