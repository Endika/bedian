import { expect, test } from 'vitest';
import { creatureImageUrl } from '../../../src/application/assets/creatureImage';

test('the address of an illustration is under the base path', () => {
  expect(creatureImageUrl('goblin-warrior')).toBe('/bedian/creatures/goblin-warrior.webp');
});

test('a monster without illustration, or none at all, has no address', () => {
  expect(creatureImageUrl('aboleth')).toBeNull();
  expect(creatureImageUrl('constructor')).toBeNull();
  expect(creatureImageUrl(null)).toBeNull();
  expect(creatureImageUrl(undefined)).toBeNull();
});
