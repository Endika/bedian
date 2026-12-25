import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ILLUSTRATED_CREATURES, OTHER_ANIMALS } from '../../../src/content/creatures/images';

test('the illustrated creatures are the files there are, all of them SRD monsters', () => {
  const files = readdirSync('public/creatures').map((file) => file.replace(/\.webp$/, ''));
  expect([...ILLUSTRATED_CREATURES, ...OTHER_ANIMALS].sort()).toStrictEqual(files.sort());
  const index: { id: string }[] = JSON.parse(
    readFileSync('src/content/srd-5.2/monster-index.json', 'utf-8'),
  );
  const known = new Set(index.map(({ id }) => id));
  expect(ILLUSTRATED_CREATURES.filter((id) => !known.has(id))).toStrictEqual([]);
});
