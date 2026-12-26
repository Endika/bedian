import { expect, test } from 'vitest';
import type { HomebrewTable } from '../../../../src/domain/mechanics/homebrewAtTable';
import { srdCombatStats } from '../../../../src/domain/mechanics/srd/combatStats';
import { full } from '../../../application/ai/contextFixtures';
import { abilityScores, classLevels, makeCharacter } from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';

const table: HomebrewTable = { campaignId: 'c1', humanGm: true, rulings: [] };

test('counts the features by the Charisma it has', () => {
  const bard = makeCharacter({
    classes: [classLevels('bard', 1)],
    baseAbilityScores: abilityScores(10, 10, 10, 10, 10, 18),
  });
  expect(srdCombatStats(bard, full, table).features[0]?.counter?.max).toBe(4);
});

test('rolls the Divine Spark with the Wisdom it has', () => {
  const cleric = makeCharacter({
    classes: [classLevels('cleric', 2)],
    baseAbilityScores: abilityScores(10, 10, 10, 10, 16, 10),
  });
  expect(srdCombatStats(cleric, full, table).divineSpark).toBe('1d8+3');
});

test('what its homebrew items give counts while they are worn', () => {
  const cloak = homebrew({
    baseItemId: 'rope',
    effects: [
      { kind: 'resistance', damageTypeId: 'fire' },
      { kind: 'advantage', on: { kind: 'save', abilityId: 'wis' } },
      { kind: 'advantage', on: { kind: 'ability', abilityId: 'str' } },
    ],
  });
  expect(
    srdCombatStats(
      makeCharacter({ classes: [classLevels('fighter', 17)], homebrew: [homebrew(), cloak] }),
      full,
      table,
    ),
  ).toMatchObject({
    resistances: ['fire'],
    saveAdvantages: ['wis'],
  });
  expect(
    srdCombatStats(makeCharacter({ homebrew: [{ ...cloak, equipped: false }] }), full, table),
  ).toMatchObject({ resistances: [], saveAdvantages: [] });
});

test('counts what its species gives, with what it wears', () => {
  const statsOf = (over: Parameters<typeof makeCharacter>[0]) =>
    srdCombatStats(makeCharacter(over), full, table);
  const plain = {
    resistances: [],
    saveAdvantages: [],
    conditionSaveAdvantages: [],
    rerollsOnes: false,
    endures: false,
  };
  expect(statsOf({})).toMatchObject(plain);
  expect(statsOf({ speciesId: 'dwarf' })).toMatchObject({
    ...plain,
    resistances: ['poison'],
    conditionSaveAdvantages: ['poisoned'],
  });
  expect(statsOf({ speciesId: 'halfling' })).toMatchObject({
    ...plain,
    conditionSaveAdvantages: ['frightened'],
    rerollsOnes: true,
  });
  expect(statsOf({ speciesId: 'orc' })).toMatchObject({ ...plain, endures: true });
  const ring = homebrew({
    baseItemId: 'rope',
    effects: [
      { kind: 'resistance', damageTypeId: 'fire' },
      { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } },
    ],
  });
  const classes = [classLevels('fighter', 17)];
  expect(statsOf({ speciesId: 'gnome', classes, homebrew: [ring] })).toMatchObject({
    resistances: ['fire'],
    saveAdvantages: ['int', 'wis', 'cha', 'dex'],
  });
});
