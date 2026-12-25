// Generated from src/domain/mechanics/srd/martialArts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { wornHomebrew } from '../../character/Homebrew.ts';
import type { Weapon } from '../../rules/RuleProfile.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const DIE_COLUMN = 'martial-arts-die';

/** What a monk fights with as it does with its body: simple melee weapons, and martial ones that are light. */
export const isMonkWeapon = ({ ranged, category, properties }: Weapon): boolean =>
  !ranged && (category === 'simple' || properties.includes('light'));

/** The faces of the Martial Arts die of a monk with no armour nor shield and nothing in hand but monk weapons; null for anybody else. */
export function martialArtsDie(resolved: ResolvedCharacter): number | null {
  const { character, profile, classes, bodyArmor, shield } = resolved;
  const monk = classes.find(({ levels }) => levels.classId === 'monk');
  if (!monk || bodyArmor !== null || shield !== null) return null;
  const held = [
    ...character.equipment.filter(({ equipped }) => equipped).map(({ itemId }) => itemId),
    ...wornHomebrew(character.homebrew).map(({ baseItemId }) => baseItemId),
  ];
  if (profile.weapons.some((weapon) => held.includes(weapon.id) && !isMonkWeapon(weapon))) {
    return null;
  }
  const column = monk.definition.progression.find(({ id }) => id === DIE_COLUMN);
  return column?.values[monk.levels.level - 1] ?? null;
}
