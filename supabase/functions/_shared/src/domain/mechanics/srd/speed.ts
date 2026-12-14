// Generated from src/domain/mechanics/srd/speed.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ProgressionColumn } from '../../rules/RuleProfile.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const HEAVY_ARMOR_SPEED_PENALTY = 3;

/**
 * Speed in metres: the best base speed, plus what features add (a fixed amount, or the value of a
 * class table column at the class level), minus the penalty of heavy armor that is too heavy.
 */
export function speed(
  resolved: ResolvedCharacter,
  strength: number,
  effects: readonly ActiveEffect[],
): number {
  const { species, classes, bodyArmor, shield } = resolved;
  const wearsArmor = bodyArmor !== null || shield !== null;
  const applies = ({ unless }: { readonly unless: 'heavy-armor' | 'armor' }): boolean =>
    unless === 'armor' ? !wearsArmor : bodyArmor === null || bodyArmor.category !== 'heavy';
  const base = Math.max(
    species.speed,
    ...effectsOfKind(effects, 'base-speed').map(({ effect }) => effect.metres),
  );
  const fixed = effectsOfKind(effects, 'speed')
    .filter(({ effect }) => applies(effect))
    .reduce((sum, { effect }) => sum + effect.addMetres, 0);
  const fromColumns = effectsOfKind(effects, 'speed-column')
    .filter(({ effect }) => applies(effect))
    .reduce((sum, { effect, level }) => {
      const column = classes
        .flatMap(({ definition }) => definition.progression)
        .find(({ id }) => id === effect.progressionId) as ProgressionColumn;
      return sum + (column.values[level - 1] as number);
    }, 0);
  const required = bodyArmor?.strengthRequirement ?? 0;
  const penalty = strength < required ? HEAVY_ARMOR_SPEED_PENALTY : 0;
  return base + fixed + fromColumns - penalty;
}
