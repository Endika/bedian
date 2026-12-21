import { describe, expect, test } from 'vitest';
import {
  defaultPortraitKey,
  defaultPortraitOf,
} from '../../../src/domain/character/defaultPortrait';

describe('the stock portrait of a character', () => {
  test.each([
    ['dragonborn', 'feminine', 'fighter', 'draconido-f-combatiente'],
    ['dwarf', 'masculine', 'wizard', 'enano-m-magico'],
    ['halfling', 'neutral', 'cleric', 'mediano-nb-sagrado'],
    ['orc', 'masculine', 'druid', 'orco-m-explorador'],
  ] as const)('%s, %s, %s is %s', (speciesId, gender, classId, key) => {
    expect(defaultPortraitKey({ speciesId, gender, classId })).toBe(key);
  });

  test('has a style for each of the twelve classes and a file for each species', () => {
    const classes =
      'barbarian fighter monk wizard sorcerer warlock bard cleric paladin ranger rogue druid';
    const styles = classes
      .split(' ')
      .map(
        (classId) =>
          defaultPortraitKey({ speciesId: 'elf', gender: 'feminine', classId })?.split('-')[2],
      );
    expect(styles).toEqual([
      ...Array(3).fill('combatiente'),
      ...Array(4).fill('magico'),
      ...Array(2).fill('sagrado'),
      ...Array(3).fill('explorador'),
    ]);
    const species = 'dragonborn dwarf elf gnome goliath halfling human orc tiefling'.split(' ');
    expect(
      new Set(
        species.map((speciesId) => defaultPortraitKey({ speciesId, gender: null, classId: null })),
      ).size,
    ).toBe(9);
  });

  test('is a neutral fighter while the gender and the class are not chosen', () => {
    expect(defaultPortraitKey({ speciesId: 'human', gender: null, classId: null })).toBe(
      'humano-nb-combatiente',
    );
    expect(
      defaultPortraitKey({ speciesId: 'human', gender: 'feminine', classId: 'homebrew' }),
    ).toBe('humano-f-combatiente');
  });

  test('is none for a species the rules profile adds', () => {
    expect(
      defaultPortraitKey({ speciesId: 'constructor', gender: 'feminine', classId: 'wizard' }),
    ).toBeNull();
  });
});

describe('the stock portrait of a sheet', () => {
  test('follows the first class, and is a fighter before there is one', () => {
    const sheet = { speciesId: 'gnome', grammaticalGender: 'masculine' } as const;
    expect(
      defaultPortraitOf({ ...sheet, classes: [{ classId: 'bard' }, { classId: 'fighter' }] }),
    ).toBe('gnomo-m-magico');
    expect(defaultPortraitOf({ ...sheet, classes: [] })).toBe('gnomo-m-combatiente');
  });
});
