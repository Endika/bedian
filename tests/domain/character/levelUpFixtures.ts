import type { LevelUpChoice } from '../../../src/domain/character/Advancement';
import type { Character } from '../../../src/domain/character/Character';
import { classLevels } from './characterFixtures';
import { fighterCharacter, masteredBy, wizardCharacter } from './creationFixtures';
import { noSpells } from './spells';

/** The fighter of the creation tests at a level, with the XP the level asks for. */
export function fighterAt(
  level: number,
  xp: number,
  overrides: Partial<Character> = {},
): Character {
  return fighterCharacter({
    classes: [classLevels('fighter', level)],
    xp,
    hitPoints: { current: 12, temporary: 0 },
    ...overrides,
  });
}

export function wizardAt(level: number, xp: number, overrides: Partial<Character> = {}): Character {
  return wizardCharacter({
    classes: [classLevels('wizard', level)],
    xp,
    ...overrides,
  });
}

/** A choice that takes the fixed hit points and picks nothing else. */
export function plainChoice(
  classId: string,
  overrides: Partial<LevelUpChoice> = {},
): LevelUpChoice {
  return {
    classId,
    hitPoints: { kind: 'fixed' },
    subclassId: null,
    picks: {},
    weaponMasteries: null,
    featDetails: {},
    multiclass: { skillIds: [], toolIds: [] },
    spells: noSpells,
    originFeats: null,
    featChoices: null,
    fightingStyleSwaps: [],
    ...overrides,
  };
}

/** The weapons a class masters at a level, for a choice that takes that level. */
export const masteredAt = (classId: string, level: number): readonly string[] =>
  masteredBy([classLevels(classId, level)])[classId] as readonly string[];
