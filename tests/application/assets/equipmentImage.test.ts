import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { equipmentImageUrl } from '../../../src/application/assets/equipmentImage';
import { ILLUSTRATED_EQUIPMENT } from '../../../src/content/equipment/images';

const { poisons } = JSON.parse(readFileSync('src/content/srd-5.2/poisons.json', 'utf-8')) as {
  poisons: { id: string }[];
};
const book = JSON.parse(readFileSync('src/content/srd-5.2/equipment.json', 'utf-8')) as {
  weapons: { id: string }[];
  armors: { id: string }[];
  items: { id: string }[];
};

test('every SRD weapon, armour, item and poison has an illustration', () => {
  const ids = [...book.weapons, ...book.armors, ...book.items, ...poisons]
    .map(({ id }) => id)
    .sort();
  expect([...ILLUSTRATED_EQUIPMENT].sort()).toStrictEqual(ids);
});

test('every illustration has its file', () => {
  const missing = ILLUSTRATED_EQUIPMENT.filter((id) => !existsSync(`public/equipment/${id}.webp`));
  expect(missing).toStrictEqual([]);
});

test('the address of an illustration is under the base path', () => {
  expect(equipmentImageUrl('longsword')).toBe('/bedian/equipment/longsword.webp');
  expect(equipmentImageUrl('oil')).toBe('/bedian/equipment/oil.webp');
});

test('an unknown id, even a name of Object, has no illustration', () => {
  expect(equipmentImageUrl('cloak-of-the-dragon')).toBeNull();
  expect(equipmentImageUrl('constructor')).toBeNull();
});
