import { expect, test } from 'vitest';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';

test('each picture has its address under the base path', () => {
  const illustrations = createContentIllustrations();
  expect(illustrations.creature('goblin-warrior')).toBe('/bedian/creatures/goblin-warrior.webp');
  expect(illustrations.equipment('longsword')).toBe('/bedian/equipment/longsword.webp');
  expect(illustrations.portrait('elfo-f-magico')).toBe('/bedian/portraits/elfo-f-magico.webp');
  expect(illustrations.portrait('creature:owlbear')).toBe('/bedian/creatures/owlbear.webp');
});

test('a spell shows its own picture, or that of its kind', () => {
  const illustrations = createContentIllustrations();
  expect(illustrations.spell('fireball')).toBe('/bedian/spells/own/fireball.webp');
  expect(illustrations.spell('fire-storm')).toBe('/bedian/spells/fuego.webp');
});

test('what has no picture has no address, not even by a name of Object', () => {
  const illustrations = createContentIllustrations();
  for (const id of ['homebrew', 'constructor']) {
    expect([
      illustrations.creature(id),
      illustrations.spell(id),
      illustrations.equipment(id),
      illustrations.portrait(`creature:${id}`),
    ]).toStrictEqual([null, null, null, null]);
  }
});
