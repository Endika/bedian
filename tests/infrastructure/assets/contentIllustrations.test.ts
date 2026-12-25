import { expect, test } from 'vitest';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';

test('each picture has its address under the base path', () => {
  const illustrations = createContentIllustrations();
  expect(illustrations.creature('goblin-warrior')).toBe('/bedian/creatures/goblin-warrior.webp');
  expect(illustrations.equipment('longsword')).toBe('/bedian/equipment/longsword.webp');
  expect(illustrations.magicItem('bag-of-holding')).toBe('/bedian/magic-items/bag-of-holding.webp');
  expect(illustrations.magicItem('longsword')).toBeNull();
  expect(illustrations.portrait('elfo-f-magico')).toBe('/bedian/portraits/elfo-f-magico.webp');
  expect(illustrations.portrait('creature:owlbear')).toBe('/bedian/creatures/owlbear.webp');
});

test('a background character shows the portrait of its script, or none', () => {
  const illustrations = createContentIllustrations();
  expect(illustrations.ambient('cantante-de-taberna')).toBe('/bedian/portraits/gente-juglar.webp');
  expect(illustrations.ambient('guardia-de-ronda')).toBe('/bedian/creatures/guard.webp');
  expect(illustrations.ambient('zorro-curioso')).toBe('/bedian/creatures/fox.webp');
  expect(illustrations.ambient('nobody')).toBeNull();
});

test('a spell shows its own picture, or that of its kind', () => {
  const illustrations = createContentIllustrations();
  expect(illustrations.spell('fireball')).toBe('/bedian/spells/own/fireball.webp');
  expect(illustrations.spell('fire-storm')).toBe('/bedian/spells/fuego.webp');
});
