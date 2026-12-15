import { describe, expect, test } from 'vitest';
import { srdTokenTraits } from '../../../../src/domain/mechanics/srd/tokenTraits';
import { makeCharacter, srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();

const traitsOf = (speciesId: string, speciesChoices: Record<string, string> = {}) =>
  srdTokenTraits(makeCharacter({ speciesId, speciesChoices }), profile);

describe('the traits of the token of a character', () => {
  test('a species without darkvision sees nothing in the dark', () => {
    expect(traitsOf('halfling').darkvisionFeet).toBe(0);
  });

  test.each([
    ['dwarf', 120],
    ['orc', 120],
    ['gnome', 60],
  ])('a %s sees %i feet in the dark', (speciesId, feet) => {
    expect(traitsOf(speciesId).darkvisionFeet).toBe(feet);
  });

  test('the drow sees farther than the rest of the elves', () => {
    expect(traitsOf('elf').darkvisionFeet).toBe(60);
    expect(traitsOf('elf', { 'elven-lineage': 'elven-lineage-drow' }).darkvisionFeet).toBe(120);
    expect(traitsOf('elf', { 'elven-lineage': 'elven-lineage-wood-elf' }).darkvisionFeet).toBe(60);
  });

  test('the size is medium when the species may be medium, and small when it can only be small', () => {
    expect(traitsOf('human').category).toBe('medium');
    expect(traitsOf('dwarf').category).toBe('medium');
    expect(traitsOf('halfling').category).toBe('small');
  });

  test('the speed is the one of the sheet, in feet', () => {
    expect(traitsOf('human').speedFeet).toBe(30);
    expect(traitsOf('goliath').speedFeet).toBe(35);
  });
});
