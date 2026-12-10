import type { CharacterSpells, ClassSpells } from '../../../src/domain/character/Character';

export const noSpells: CharacterSpells = { byClass: {}, bonusCantripIds: {} };

/** The spells of the classes named, each list empty unless given. */
export function spellsOf(
  byClass: Readonly<Record<string, Partial<ClassSpells>>>,
  bonusCantripIds: CharacterSpells['bonusCantripIds'] = {},
): CharacterSpells {
  return {
    byClass: Object.fromEntries(
      Object.entries(byClass).map(([classId, lists]) => [
        classId,
        { cantripIds: [], preparedIds: [], spellbookIds: [], ...lists },
      ]),
    ),
    bonusCantripIds,
  };
}
