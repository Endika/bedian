import { expect, test } from 'vitest';
import { spellImageUrl } from '../../../src/application/assets/spellImage';

test('the address of an illustration is under the base path, by effect type', () => {
  expect(spellImageUrl('fire-storm')).toBe('/bedian/spells/fuego.webp');
  expect(spellImageUrl('mass-heal')).toBe('/bedian/spells/curacion.webp');
});

test('a spell with an illustration of its own shows that one', () => {
  expect(spellImageUrl('fireball')).toBe('/bedian/spells/own/fireball.webp');
});

test('an unknown id, even a name of Object, has no illustration', () => {
  expect(spellImageUrl('homebrew-spell')).toBeNull();
  expect(spellImageUrl('constructor')).toBeNull();
});
