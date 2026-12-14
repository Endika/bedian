// Generated from src/domain/mechanics/srd/classAdvancement.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassLevels } from '../../character/Character.ts';

/**
 * The classes after taking a level in one: a class the character lacks joins at level 1, and the
 * hit points gained go after those of the levels before, which take the fixed value when the list
 * is shorter. The first class has no entry for its level 1.
 */
export function advanceClass(
  classes: readonly ClassLevels[],
  classId: string,
  subclassId: string | null,
  hitPoints: number,
  fixedHitPoints: number,
): ClassLevels[] {
  const index = classes.findIndex((levels) => levels.classId === classId);
  if (index === -1) {
    return [...classes, { classId, subclassId, level: 1, hitPointRolls: [hitPoints] }];
  }
  const current = classes[index] as ClassLevels;
  const gainedBefore = index === 0 ? current.level - 1 : current.level;
  const rolls = Array.from(
    { length: gainedBefore },
    (_, position) => current.hitPointRolls[position] ?? fixedHitPoints,
  );
  return classes.map((levels, position) =>
    position === index
      ? {
          ...current,
          subclassId: subclassId === null ? current.subclassId : subclassId,
          level: current.level + 1,
          hitPointRolls: [...rolls, hitPoints],
        }
      : levels,
  );
}
