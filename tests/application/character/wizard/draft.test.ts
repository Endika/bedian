import { describe, expect, test } from 'vitest';
import { emptyDraft, initialState } from '../../../../src/application/character/wizard/draft';
import { CHARACTER_ID, SEED } from './wizardHarness';

describe('the draft of a new character', () => {
  test('starts empty, with the standard array and the lowest point buy', () => {
    const none = { str: null, dex: null, con: null, int: null, wis: null, cha: null };
    const emptyFeat = {
      listClassId: null,
      abilityId: null,
      cantripIds: [],
      spellIds: [],
      skillIds: [],
      toolIds: [],
    };
    expect(emptyDraft(SEED, CHARACTER_ID)).toEqual({
      seed: SEED,
      characterId: CHARACTER_ID,
      classId: null,
      backgroundId: null,
      speciesId: null,
      speciesChoices: {},
      speciesAbility: null,
      alignmentId: null,
      languageIds: [],
      method: 'standard-array',
      slots: none,
      pointBuy: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
      increaseMode: 'two-one',
      increasePlusTwo: null,
      increasePlusOne: null,
      skillIds: [],
      expertiseSkillIds: [],
      toolIds: [],
      backgroundToolId: null,
      featureChoices: {},
      masteryIds: [],
      backgroundFeat: emptyFeat,
      speciesFeat: emptyFeat,
      classPackageId: null,
      backgroundPackageId: null,
      categoryItems: {},
      purchases: [],
      spells: { cantripIds: [], preparedIds: [], spellbookIds: [] },
      name: '',
      gender: null,
      personality: { traits: '', ideals: '', bonds: '', flaws: '', relationships: '' },
    });
  });

  test('begins at the class step, which is the only one visited, with nothing cleared', () => {
    expect(initialState(SEED, CHARACTER_ID)).toEqual({
      draft: emptyDraft(SEED, CHARACTER_ID),
      cleared: null,
      step: 'class',
      visited: ['class'],
    });
  });
});
