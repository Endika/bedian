// Generated from src/domain/mechanics/srd/subclassSpells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CharacterClass } from '../../rules/RuleProfile.ts';

/** Those that depend on an option only when it is among the picks. */
export function alwaysPreparedSpellIds(
  definition: Pick<CharacterClass, 'subclasses'>,
  subclassId: string | null,
  classLevel: number,
  pickedOptionIds: readonly string[],
): string[] {
  return definition.subclasses
    .filter(({ id }) => id === subclassId)
    .flatMap(({ alwaysPreparedSpells }) => alwaysPreparedSpells)
    .filter(
      ({ level, optionId }) =>
        level <= classLevel && (optionId === undefined || pickedOptionIds.includes(optionId)),
    )
    .flatMap(({ spellIds }) => spellIds);
}
