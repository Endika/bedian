import type { ClassLevels } from '../../character/Character';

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
