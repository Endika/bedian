// Generated from src/domain/rules/assertLengths.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ProfileError } from './ProfileError.ts';
import type { CharacterClass, RuleProfile } from './RuleProfile.ts';

function tablesOf({ weaponMasteryByLevel, spellcasting, progression }: CharacterClass) {
  return Object.entries<readonly unknown[]>({
    weaponMasteryByLevel,
    ...(spellcasting && {
      'spellcasting.cantripsKnown': spellcasting.cantripsKnown,
      'spellcasting.spellsPrepared': spellcasting.spellsPrepared,
      'spellcasting.spellSlots': spellcasting.spellSlots,
    }),
    ...Object.fromEntries(progression.map(({ id, values }) => [`progression "${id}"`, values])),
  });
}

export function assertLengths({ maxLevel, classes, ...profile }: RuleProfile): void {
  if (!Number.isInteger(maxLevel) || maxLevel < 1) {
    throw new ProfileError('maxLevel must be a positive integer');
  }
  for (const key of ['xpByLevel', 'proficiencyBonusByLevel'] as const) {
    if (profile[key].length !== maxLevel) {
      throw new ProfileError(`${key} must have one entry per level (${maxLevel})`);
    }
  }
  for (const characterClass of classes) {
    for (const [name, table] of tablesOf(characterClass)) {
      if (table.length < maxLevel) {
        throw new ProfileError(
          `class "${characterClass.id}" ${name} needs at least ${maxLevel} entries`,
        );
      }
    }
  }
}
