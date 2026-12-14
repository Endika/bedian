// Generated from src/domain/mechanics/srd/effects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Effect } from '../../rules/RuleProfile.ts';
import { featuresOf, type ResolvedCharacter } from './resolveCharacter.ts';

/** An effect the character has, with the level its conditions and per-level amounts count: the class level for a class feature, the character level otherwise. */
export interface ActiveEffect<E extends Effect = Effect> {
  readonly effect: E;
  readonly level: number;
}

export function activeEffects(resolved: ResolvedCharacter): ActiveEffect[] {
  const { profile, classes, totalLevel, species, background, speciesPicks, featSelections } =
    resolved;
  const sources = [
    ...classes.flatMap((resolvedClass) =>
      featuresOf(resolvedClass)
        .filter((feature) => feature.level <= resolvedClass.levels.level)
        .map(({ id }) => ({ id, level: resolvedClass.levels.level })),
    ),
    ...resolved.featureOptions.map(({ option, classLevel }) => ({
      id: option.id,
      level: classLevel,
    })),
    ...[
      ...species.traits.map(({ id }) => id),
      ...speciesPicks.lineageOptionIds,
      ...featSelections.map(({ feat }) => feat.id),
      background.originFeat,
      ...speciesPicks.featIds,
    ].map((id) => ({ id, level: totalLevel })),
  ];
  const levelOf = new Map(sources.map(({ id, level }) => [id, level]));
  return profile.effects.flatMap(({ id, effects }) => {
    const level = levelOf.get(id);
    return level === undefined
      ? []
      : effects
          .filter(({ minClassLevel }) => minClassLevel === undefined || level >= minClassLevel)
          .map((effect) => ({ effect, level }));
  });
}

export function effectsOfKind<K extends Effect['kind']>(
  effects: readonly ActiveEffect[],
  kind: K,
): ActiveEffect<Extract<Effect, { kind: K }>>[] {
  return effects.filter(({ effect }) => effect.kind === kind) as ActiveEffect<
    Extract<Effect, { kind: K }>
  >[];
}
