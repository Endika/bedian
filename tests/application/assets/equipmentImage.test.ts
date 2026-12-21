import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { equipmentImageUrl } from '../../../src/application/assets/equipmentImage';
import { EQUIPMENT_IMAGE_KEYS } from '../../../src/content/equipment/images';

const book = JSON.parse(readFileSync('src/content/srd-5.2/equipment.json', 'utf-8')) as {
  weapons: { id: string }[];
  armors: { id: string }[];
  items: { id: string }[];
};

test('every SRD weapon, armour and item has an illustration', () => {
  const ids = [...book.weapons, ...book.armors, ...book.items].map(({ id }) => id).sort();
  expect(Object.keys(EQUIPMENT_IMAGE_KEYS).sort()).toStrictEqual(ids);
});

test('every illustration key has its file', () => {
  const missing = [...new Set(Object.values(EQUIPMENT_IMAGE_KEYS))].filter(
    (key) => !existsSync(`public/equipment/${key}.webp`),
  );
  expect(missing).toStrictEqual([]);
});

test('the address of an illustration is under the base path', () => {
  expect(equipmentImageUrl('longsword')).toBe('/bedian/equipment/longsword.webp');
  expect(equipmentImageUrl('rope')).toBe('/bedian/equipment/climbing.webp');
});

test('an unknown id, even a name of Object, has no illustration', () => {
  expect(equipmentImageUrl('cloak-of-the-dragon')).toBeNull();
  expect(equipmentImageUrl('constructor')).toBeNull();
});
