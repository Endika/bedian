// Generated from src/domain/mechanics/srd/weaponMasteries.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { WeaponMasteryOffer } from '../../character/Advancement.ts';
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { CharacterClass, RuleProfile } from '../../rules/RuleProfile.ts';
import { repeated } from '../../shared/lists.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

/**
 * How many weapons the class lets the character master at the level, and which: those with a
 * mastery property that the class is proficient in. A class the profile limits to melee weapons gets no ranged ones.
 */
export function masteryOffer(
  profile: Pick<RuleProfile, 'weapons' | 'levelAdvancement'>,
  { id, weaponMasteryByLevel, weaponProficiencies }: CharacterClass,
  level: number,
): WeaponMasteryOffer {
  return {
    count: weaponMasteryByLevel[level - 1] as number,
    weaponIds: profile.weapons
      .filter(
        (weapon) =>
          weapon.mastery !== null &&
          !(weapon.ranged && profile.levelAdvancement.meleeMasteryClassIds.includes(id)) &&
          (weaponProficiencies.categories.includes(weapon.category) ||
            weaponProficiencies.weaponIds.includes(weapon.id)),
      )
      .map(({ id }) => id),
  };
}

/** Whether each class has the weapon masteries its level asks for, offered and once each, and none for a class the character lacks. */
export function weaponMasteryIssues({
  character,
  classes,
  profile,
}: ResolvedCharacter): ValidationIssue[] {
  const held = classes.map(({ definition }) => definition.id);
  return [
    ...Object.keys(character.weaponMasteryIds)
      .filter((classId) => !held.includes(classId))
      .map((classId) => issue('weapon-mastery-class-not-held', classId)),
    ...classes.flatMap(({ definition, levels }) => {
      const { count, weaponIds } = masteryOffer(profile, definition, levels.level);
      const picks = Object.entries(character.weaponMasteryIds)
        .filter(([classId]) => classId === definition.id)
        .flatMap(([, ids]) => ids);
      return [
        ...issueIf(picks.length !== count, 'weapon-mastery-count-mismatch', definition.id, count),
        ...picks
          .filter((id) => !weaponIds.includes(id))
          .map((id) => issue('weapon-mastery-not-offered', id)),
        ...repeated(picks).map((id) => issue('weapon-mastery-duplicate', id)),
      ];
    }),
  ];
}
