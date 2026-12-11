import { describe, expect, test } from 'vitest';
import {
  listClassesOf,
  proficientSkills,
  skillOfSpecies,
  speciesGivesSpells,
  speciesOf,
} from '../../../../src/application/character/wizard/origin';
import type { Background, FeatChoiceSpec } from '../../../../src/domain/rules/RuleProfile';
import { play, profile } from './wizardHarness';

const background = (id: string) =>
  profile.backgrounds.find((candidate) => candidate.id === id) as Background;
const species = (id: string) => speciesOf(profile, id);

const spec = profile.feats.find(({ id }) => id === 'magic-initiate')?.choices as Extract<
  FeatChoiceSpec,
  { kind: 'spells' }
>;

describe('the lists a feat of spells takes from', () => {
  test('the background narrows them to the one it names', () => {
    expect(listClassesOf('background', spec, background('acolyte'))).toEqual(['cleric']);
  });

  test('a background that names none leaves them all', () => {
    expect(listClassesOf('background', spec, background('soldier'))).toEqual([
      'cleric',
      'druid',
      'wizard',
    ]);
  });

  test('the species is not narrowed by the background', () => {
    expect(listClassesOf('species', spec, background('acolyte'))).toEqual([
      'cleric',
      'druid',
      'wizard',
    ]);
  });

  test('without a background there is nothing to narrow', () => {
    expect(listClassesOf('background', spec, null)).toEqual(['cleric', 'druid', 'wizard']);
  });
});

describe('the skill a species gives', () => {
  const start = [
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
  ] as const;

  test('is none without a species', () => {
    expect(skillOfSpecies(null, play([]).draft)).toEqual([]);
  });

  test('is the one picked for a choice of skill', () => {
    const { draft } = play([
      ...start,
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
    ]);
    expect(skillOfSpecies(species('human'), draft)).toEqual(['stealth']);
  });

  test('is none while the choice is not picked, and a choice of another kind is not a skill', () => {
    const picked = play([
      ...start,
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'alert' },
    ]).draft;
    expect(skillOfSpecies(species('human'), picked)).toEqual([]);
    expect(skillOfSpecies(species('human'), play(start).draft)).toEqual([]);
  });
});

describe('the species that give spells', () => {
  test('is none for no species', () => {
    expect(speciesGivesSpells(null, {})).toBe(false);
  });

  test('a species with spells of its own gives them', () => {
    expect(speciesGivesSpells(species('tiefling'), {})).toBe(true);
  });

  test('a lineage with spells gives them once picked, and not before or for another', () => {
    expect(speciesGivesSpells(species('elf'), {})).toBe(false);
    expect(speciesGivesSpells(species('elf'), { 'elven-lineage': 'elven-lineage-drow' })).toBe(
      true,
    );
    expect(speciesGivesSpells(species('elf'), { 'elven-lineage': 'nothing' })).toBe(false);
  });

  test('a lineage that picked an option with no spells gives none', () => {
    expect(
      speciesGivesSpells(species('dragonborn'), {
        'draconic-ancestry': 'draconic-ancestor-black',
      }),
    ).toBe(false);
  });

  test('a species with neither spells nor lineage gives none', () => {
    expect(speciesGivesSpells(species('human'), {})).toBe(false);
  });
});

describe('the skills held so far', () => {
  test('are none without a background', () => {
    expect(proficientSkills(play([]).draft, profile)).toEqual([]);
  });

  test('are those of the background, the species, the class picks and the feats, each once', () => {
    const { draft } = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
      { type: 'toggle', field: 'skillIds', id: 'insight' },
    ]);
    const full = {
      ...draft,
      backgroundFeat: { ...draft.backgroundFeat, skillIds: ['arcana', 'insight'] },
      speciesFeat: { ...draft.speciesFeat, skillIds: ['history'] },
    };
    expect(proficientSkills(full, profile)).toEqual([
      'athletics',
      'intimidation',
      'stealth',
      'insight',
      'arcana',
      'history',
    ]);
  });
});
