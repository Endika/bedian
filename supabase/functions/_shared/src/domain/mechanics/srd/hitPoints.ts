// Generated from src/domain/mechanics/srd/hitPoints.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityModifiers } from './abilityScores.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

/**
 * Maximum hit points: the first level of the first class has the maximum, the rest the roll or
 * the fixed value, never below 1; features add per level of the class or of the character.
 */
export function maxHitPoints(
  { classes, profile, totalLevel }: ResolvedCharacter,
  modifiers: AbilityModifiers,
  effects: readonly ActiveEffect[],
): number {
  const { levelOneHitPoints, fixedHitPoints } = profile.levelAdvancement;
  const constitution = modifiers.con;
  const fromClasses = classes.reduce((total, { levels, definition }, index) => {
    const isFirstClass = index === 0;
    const fixed = fixedHitPoints[definition.id] as number;
    let gained = 0;
    for (let level = 1; level <= levels.level; level++) {
      if (isFirstClass && level === 1) {
        gained += (levelOneHitPoints[definition.id] as number) + constitution;
      } else {
        const roll = levels.hitPointRolls[isFirstClass ? level - 2 : level - 1];
        gained += Math.max(1, (roll === undefined ? fixed : roll) + constitution);
      }
    }
    return total + gained;
  }, 0);
  const fromEffects = effectsOfKind(effects, 'max-hp').reduce(
    (sum, { effect, level }) =>
      sum + effect.perLevel * (effect.scope === 'class' ? level : totalLevel),
    0,
  );
  return fromClasses + fromEffects;
}
