import { describe, expect, test } from 'vitest';
import {
  COVER_GROUPS,
  coverGroupOf,
  coverOptions,
} from '../../../../src/application/board/table/coverPortraits';
import { COVER_PORTRAITS } from '../../../../src/content/people/coverPortraits';
import { createContentIllustrations } from '../../../../src/infrastructure/assets/contentIllustrations';

const illustrations = createContentIllustrations();
const CREATURES = [
  { id: 'goblin-warrior', name: 'Goblin guerrero' },
  { id: 'not-drawn', name: 'Sin dibujo' },
];

describe('the portraits offered to a disguise', () => {
  test('are only the ones the server takes, whatever the group', () => {
    const offered = COVER_GROUPS.flatMap(({ id }) => coverOptions(id, CREATURES, illustrations));
    expect(offered).toHaveLength(24 + 1 + 108);
    expect(offered.every(({ id }) => COVER_PORTRAITS.has(id))).toBe(true);
  });

  test('of people go by what they are', () => {
    expect(coverOptions('people', CREATURES, illustrations)[0]).toStrictEqual({
      id: 'gente-alcaldesa',
      name: 'Alcaldesa',
      called: 'Alcaldesa',
    });
  });

  test('of creatures are the drawn ones of the bestiary, by its names', () => {
    expect(coverOptions('creatures', CREATURES, illustrations)).toStrictEqual([
      { id: 'creature:goblin-warrior', name: 'Goblin guerrero', called: 'Goblin guerrero' },
    ]);
  });

  test('of adventurers say the species, the gender and the style, and each one is told apart', () => {
    const options = coverOptions('adventurers', CREATURES, illustrations);
    expect(options.find(({ id }) => id === 'draconido-nb-sagrado')).toStrictEqual({
      id: 'draconido-nb-sagrado',
      name: 'Dracónido, neutro, de fe',
      called: 'Dracónido',
    });
    expect(new Set(options.map(({ name }) => name)).size).toBe(108);
    expect(options.some(({ name }) => name.includes('undefined'))).toBe(false);
  });

  test.each([
    [null, 'people'],
    ['gente-nina', 'people'],
    ['creature:goblin-warrior', 'creatures'],
    ['elfo-f-magico', 'adventurers'],
  ])('with %s the gallery opens at %s', (portrait, group) => {
    expect(coverGroupOf(portrait)).toBe(group);
  });
});
