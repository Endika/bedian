// Generated from src/domain/mechanics/srd/abilityScores.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { abilityModifier } from '../../rules/abilityModifier.ts';
import type { AbilityId, Feat } from '../../rules/RuleProfile.ts';
import { type ActiveEffect, effectsOfKind } from './effects.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

export type AbilityModifiers = Readonly<Record<AbilityId, number>>;

export const SCORE_MAX = 20;
const EPIC_BOON_SCORE_MAX = 30;

/** The score a feat may raise an ability to: 20, or 30 for an epic boon. */
export const scoreMaximumOf = ({ category }: Pick<Feat, 'category'>): number =>
  category === 'epic-boon' ? EPIC_BOON_SCORE_MAX : SCORE_MAX;

/** Adds the increase without passing the maximum, and without taking anything from a score that is already above it. */
const raise = (score: number, increase: number, max: number): number =>
  Math.max(score, Math.min(max, score + increase));

/**
 * The scores after the base scores, the increases of the background and of the feats (up to 20,
 * or 30 for an epic boon) and the increases that features give, each with its own maximum.
 */
export function finalAbilityScores(
  { character, profile, featSelections }: ResolvedCharacter,
  effects: readonly ActiveEffect[],
): Map<AbilityId, number> {
  const increases = effectsOfKind(effects, 'ability-increase').map(({ effect }) => effect);
  return new Map(
    profile.abilities.map(({ id }) => {
      const background = raise(
        character.baseAbilityScores[id],
        character.backgroundAbilityIncreases[id] ?? 0,
        SCORE_MAX,
      );
      const withFeats = featSelections.reduce(
        (score, { selection, feat }) =>
          raise(score, selection.abilityIncreases[id] ?? 0, scoreMaximumOf(feat)),
        background,
      );
      return [
        id,
        increases
          .filter(({ abilities }) => abilities.includes(id))
          .reduce((score, { value, max }) => raise(score, value, max), withFeats),
      ];
    }),
  );
}

export function abilityModifiers(scores: ReadonlyMap<AbilityId, number>): AbilityModifiers {
  return Object.fromEntries(
    [...scores].map(([id, score]) => [id, abilityModifier(score)]),
  ) as AbilityModifiers;
}
