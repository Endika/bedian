// Generated from src/application/character/levelUp/increases.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityIncreases, Character } from '../../../domain/character/Character.ts';
import { deriveStats } from '../../../domain/character/deriveStats.ts';
import {
  type MechanicsRegistry,
  standardMechanics,
} from '../../../domain/mechanics/MechanicsRegistry.ts';
import type { AbilityId, Feat, RuleProfile } from '../../../domain/rules/RuleProfile.ts';

/** How a feat lets its taker raise the scores: which, how much each, how much in all. */
export interface IncreaseRule {
  readonly abilityIds: readonly AbilityId[];
  readonly perAbility: number;
  readonly total: number;
  /** The highest score the feat lets an ability reach. */
  readonly scoreMaximum: number;
}

/** Null for a feat that raises no score. Every shape of a feat adds up to the same total, so the total and the most one score may take describe them all. */
export function increaseRule(
  feat: Feat,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): IncreaseRule | null {
  if (feat.abilityIncrease === null) return null;
  const { abilityIds, shapes } = feat.abilityIncrease;
  return {
    abilityIds,
    perAbility: Math.max(...shapes.map(([first]) => first as number)),
    total: (shapes[0] as readonly number[]).reduce((sum, value) => sum + value, 0),
    scoreMaximum: mechanics.forProfile(profile).advancement.abilityScoreMaximum(feat),
  };
}

export const spentOf = (increases: AbilityIncreases): number =>
  Object.values(increases).reduce((sum, value) => sum + value, 0);

/**
 * The increases after one more point, or one less, on an ability; what the rule does not allow
 * leaves them as they are. `scores` are the scores the character has before the increases.
 */
export function bumped(
  increases: AbilityIncreases,
  rule: IncreaseRule,
  abilityId: AbilityId,
  delta: 1 | -1,
  scores: Readonly<Record<AbilityId, number>>,
): AbilityIncreases {
  const current = Object.hasOwn(increases, abilityId) ? (increases[abilityId] as number) : 0;
  const next = current + delta;
  const allowed =
    rule.abilityIds.includes(abilityId) &&
    next >= 0 &&
    next <= rule.perAbility &&
    scores[abilityId] + next <= rule.scoreMaximum &&
    spentOf(increases) + delta <= rule.total;
  if (!allowed) return increases;
  const { [abilityId]: _dropped, ...rest } = increases;
  return next === 0 ? rest : { ...rest, [abilityId]: next };
}

/** The scores the character has now, which the increases of a feat add to. */
export function currentScores(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): Readonly<Record<AbilityId, number>> {
  return Object.fromEntries(
    deriveStats(character, profile, mechanics).abilities.map(({ id, score }) => [id, score]),
  ) as Readonly<Record<AbilityId, number>>;
}
