import { expect, test } from 'vitest';
import type { HomebrewTable } from '../../../../src/domain/mechanics/homebrewAtTable';
import { srdCombatStats } from '../../../../src/domain/mechanics/srd/combatStats';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { full } from '../../../application/ai/contextFixtures';
import { classLevels, makeCharacter } from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';

const table: HomebrewTable = { campaignId: 'c1', humanGm: true, rulings: [] };

test('a character brings its initiative, its armour class and its attacks to a fight, as the SRD derives them', () => {
  const character = makeCharacter();
  const derived = srdDerivation.derive(character, full);
  expect(srdCombatStats(character, full, table)).toStrictEqual({
    initiativeModifier: derived.initiative,
    attacksPerAction: derived.attacksPerAction,
    armorClass: derived.armorClass.value,
    weaponAttacks: derived.weaponAttacks,
    savingThrows: derived.savingThrows.map(({ abilityId, bonus }) => ({ abilityId, bonus })),
    saveAdvantages: [],
    resistances: [],
    creatureTypeId: 'humanoid',
  });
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

test('an item that the table has not accepted gives nothing', () => {
  const strong = homebrew({ effects: [{ kind: 'attack', bonus: 3 }] });
  const { weaponAttacks } = srdCombatStats(makeCharacter({ homebrew: [strong] }), full, table);
  const plain = srdCombatStats(
    makeCharacter({ homebrew: [{ ...strong, effects: [] }] }),
    full,
    table,
  );
  expect(weaponAttacks).toStrictEqual(plain.weaponAttacks);
});
