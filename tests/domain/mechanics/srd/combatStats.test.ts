import { expect, test } from 'vitest';
import { srdCombatStats } from '../../../../src/domain/mechanics/srd/combatStats';
import { srdDerivation } from '../../../../src/domain/mechanics/srd/srdDerivation';
import { full } from '../../../application/ai/contextFixtures';
import { makeCharacter } from '../../character/characterFixtures';

test('a character brings its initiative, its armour class and its attacks to a fight, as the SRD derives them', () => {
  const character = makeCharacter();
  const derived = srdDerivation.derive(character, full);
  expect(srdCombatStats(character, full)).toStrictEqual({
    initiativeModifier: derived.initiative,
    attacksPerAction: derived.attacksPerAction,
    armorClass: derived.armorClass.value,
    weaponAttacks: derived.weaponAttacks,
    savingThrows: derived.savingThrows.map(({ abilityId, bonus }) => ({ abilityId, bonus })),
  });
});
