import type { WeaponAttackStats } from '../../domain/character/DerivedStats';
import type { HomebrewFoe } from '../../domain/character/Homebrew';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import { formatSigned, nameOf } from '../compendium/format';
import type { AttackSource } from './CombatGateway';
import { SHEET_FAILED, SHEET_LOADING } from './combatTexts';

export type AttackChoice = { id: string; name: string; label: string; source: AttackSource };

export function attackChoices(
  attacks: readonly WeaponAttackStats[],
  { damageTypes, creatureTypes }: Pick<RuleProfile, 'damageTypes' | 'creatureTypes'>,
): AttackChoice[] {
  const typed = (dice: string, damageTypeId: string): string =>
    `${dice} ${nameOf(damageTypes, damageTypeId).toLowerCase()}`;
  const foeText = (foe: HomebrewFoe): string =>
    foe.kind === 'words' ? foe.text : nameOf(creatureTypes, foe.creatureTypeId).toLowerCase();
  return attacks.map((attack) => {
    const extra = (attack.extraDamage ?? []).map(
      ({ dice, damageTypeId, against }) =>
        ` y ${typed(dice, damageTypeId)}${against === null ? '' : ` contra ${foeText(against)}`}`,
    );
    return {
      id: attack.weaponId,
      name: attack.name,
      label: `${attack.name} ${formatSigned(attack.bonus)}, ${typed(attack.damage, attack.damageTypeId)}${extra.join('')}`,
      source: { weaponId: attack.weaponId },
    };
  });
}

export type SheetState = 'loading' | 'failed' | 'ready';

export const attackWhy = (sheet: SheetState): string | null => {
  if (sheet === 'loading') return SHEET_LOADING;
  return sheet === 'failed' ? SHEET_FAILED : null;
};
