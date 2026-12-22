import { expect, test } from 'vitest';
import { srdCombatStats } from '../../../../src/domain/mechanics/srd/combatStats';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { full } from '../../../application/ai/contextFixtures';
import { makeCharacter } from '../../character/characterFixtures';
import { homebrew } from '../../character/homebrewFixtures';

test('a character brings its initiative, its armour class and its attacks to a fight, as the SRD derives them', () => {
  const character = makeCharacter();
  const derived = srdDerivation.derive(character, full);
  expect(srdCombatStats(character, full)).toStrictEqual({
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
  expect(srdCombatStats(makeCharacter({ homebrew: [homebrew(), cloak] }), full)).toMatchObject({
    resistances: ['fire'],
    saveAdvantages: ['wis'],
  });
  expect(
    srdCombatStats(makeCharacter({ homebrew: [{ ...cloak, equipped: false }] }), full),
  ).toMatchObject({ resistances: [], saveAdvantages: [] });
});
