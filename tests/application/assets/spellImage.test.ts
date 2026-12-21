import { expect, test } from 'vitest';
import { spellImageUrl } from '../../../src/application/assets/spellImage';

test('the address of an illustration is under the base path, by effect type', () => {
  expect(spellImageUrl('fireball')).toBe('/bedian/spells/fuego.webp');
  expect(spellImageUrl('cure-wounds')).toBe('/bedian/spells/curacion.webp');
});

test('an unknown id, even a name of Object, has no illustration', () => {
  expect(spellImageUrl('homebrew-spell')).toBeNull();
  expect(spellImageUrl('constructor')).toBeNull();
});
