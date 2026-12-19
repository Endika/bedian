import type { WeaponAttackStats } from '../../domain/character/DerivedStats';
import { formatSigned } from '../compendium/format';
import type { AttackSource } from './CombatGateway';
import { SHEET_FAILED, SHEET_LOADING } from './combatTexts';

/** An attack of the sheet that the person may make, as it reads in a list. */
export type AttackChoice = { id: string; name: string; label: string; source: AttackSource };

/** «Espada larga +5, 1d8+3 cortante»: the name, what is added to hit, and the damage with its type. */
export function attackChoices(
  attacks: readonly WeaponAttackStats[],
  damageTypes: readonly { id: string; name: string }[],
): AttackChoice[] {
  return attacks.map((attack) => {
    const type =
      damageTypes.find(({ id }) => id === attack.damageTypeId)?.name ?? attack.damageTypeId;
    return {
      id: attack.weaponId,
      name: attack.name,
      label: `${attack.name} ${formatSigned(attack.bonus)}, ${attack.damage} ${type.toLowerCase()}`,
      source: { weaponId: attack.weaponId },
    };
  });
}

export type SheetState = 'loading' | 'failed' | 'ready';

/** Why «Atacar» cannot be used now, or null: what the turn has left comes first, then the state of the sheet that gives the attacks. */
export const attackWhy = (turnWhy: string | null, sheet: SheetState): string | null => {
  if (turnWhy !== null) return turnWhy;
  if (sheet === 'loading') return SHEET_LOADING;
  return sheet === 'failed' ? SHEET_FAILED : null;
};
