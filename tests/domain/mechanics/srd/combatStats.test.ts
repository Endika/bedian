import { expect, test } from 'vitest';
import type { HomebrewTable } from '../../../../src/domain/mechanics/homebrewAtTable';
import { srdCombatStats } from '../../../../src/domain/mechanics/srd/combatStats';
import { full } from '../../../application/ai/contextFixtures';
import { classLevels, makeCharacter } from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';

const table: HomebrewTable = { campaignId: 'c1', humanGm: true, rulings: [] };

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
