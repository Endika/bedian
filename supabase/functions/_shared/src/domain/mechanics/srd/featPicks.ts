// Generated from src/domain/mechanics/srd/featPicks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityIncreases } from '../../character/Character.ts';
import {
  issue,
  type ValidationIssue,
  type ValidationIssueCode,
} from '../../character/ValidationIssue.ts';
import type { AbilityId, Feat, FeatureChoice } from '../../rules/RuleProfile.ts';
import { byDescending } from '../../shared/lists.ts';
import { scoreMaximumOf } from './abilityScores.ts';
import { featuresOf, type ResolvedCharacter } from './resolveCharacter.ts';

export type FeatRequest = Extract<FeatureChoice, { kind: 'feat' }>;

export function heldFeatIds(resolved: ResolvedCharacter): string[] {
  return [
    ...resolved.featSelections.map(({ feat }) => feat.id),
    resolved.background.originFeat,
    ...resolved.speciesPicks.featIds,
  ];
}

const namedBy = (id: string, featureId: string): boolean => id.endsWith(`-${featureId}`);

/** `featureId` is without the class. The one being gained counts. */
function hasFeature(
  resolved: ResolvedCharacter,
  featureId: string,
  gaining: string | null,
): boolean {
  return (
    (gaining !== null && namedBy(gaining, featureId)) ||
    resolved.classes.some((resolvedClass) =>
      featuresOf(resolvedClass).some(
        ({ id, level }) => level <= resolvedClass.levels.level && namedBy(id, featureId),
      ),
    )
  );
}

export interface FeatMoment {
  readonly resolved: ResolvedCharacter;
  readonly levelAfter: number;
  readonly scores: ReadonlyMap<AbilityId, number>;
  /** Besides the one taken. */
  readonly held: readonly string[];
  /** It counts as had for the prerequisite. */
  readonly gaining: string | null;
}

function prerequisiteMet(feat: Feat, moment: FeatMoment): boolean {
  const { resolved, levelAfter, scores, gaining } = moment;
  const { prerequisite } = feat;
  if (prerequisite === null) {
    return true;
  }
  const { minLevel, abilityScore, featureId } = prerequisite;
  return (
    levelAfter >= (minLevel ?? 0) &&
    (abilityScore === null ||
      abilityScore.abilities.some(
        (abilityId) => (scores.get(abilityId) as number) >= abilityScore.minimum,
      )) &&
    (featureId === null || hasFeature(resolved, featureId, gaining))
  );
}

/** At the level after gaining the feat. */
export function featProblems(
  feat: Feat,
  request: Pick<FeatRequest, 'category' | 'anyFeat'>,
  moment: FeatMoment,
): ValidationIssueCode[] {
  if (feat.category !== request.category && !request.anyFeat) {
    return ['feat-not-offered'];
  }
  const failures: readonly (readonly [boolean, ValidationIssueCode])[] = [
    [!prerequisiteMet(feat, moment), 'feat-prerequisite'],
    [!feat.repeatable && moment.held.includes(feat.id), 'feat-not-repeatable'],
  ];
  return failures.filter(([failed]) => failed).map(([, code]) => code);
}

/**
 * One of the shapes its data says (+2 or +1 and +1 for Ability Score Improvement, +1 for an epic
 * boon or Grappler), on its abilities and none wasted against the maximum.
 */
export function featIncreaseIssues(
  feat: Feat,
  increases: AbilityIncreases,
  scores: ReadonlyMap<AbilityId, number>,
): ValidationIssue[] {
  const entries = Object.entries(increases) as [AbilityId, number][];
  if (feat.abilityIncrease === null) {
    return entries.length === 0 ? [] : [issue('feat-increase-invalid', feat.id)];
  }
  const { abilityIds, shapes } = feat.abilityIncrease;
  const shape = entries
    .map(([, value]) => value)
    .sort(byDescending)
    .join();
  if (!shapes.some((allowed) => allowed.join() === shape)) {
    return [issue('feat-increase-invalid', feat.id)];
  }
  return [
    ...entries
      .filter(([abilityId]) => !abilityIds.includes(abilityId))
      .map(([abilityId]) => issue('feat-increase-not-offered', abilityId)),
    ...entries
      .filter(
        ([abilityId, value]) => (scores.get(abilityId) as number) + value > scoreMaximumOf(feat),
      )
      .map(([abilityId]) => issue('feat-increase-wasted', abilityId)),
  ];
}
