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

/** The feats the character has: the picks of its levels, the origin feat of the background and those of the species. */
export function heldFeatIds(resolved: ResolvedCharacter): string[] {
  return [
    ...resolved.featSelections.map(({ feat }) => feat.id),
    resolved.background.originFeat,
    ...resolved.speciesPicks.featIds,
  ];
}

const namedBy = (id: string, featureId: string): boolean => id.endsWith(`-${featureId}`);

/** Whether a feature of a class of the character, named by its id without the class, has been gained or is the one being gained. */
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

/** What a feat is taken in: the character and what it has at the level it reaches. */
export interface FeatMoment {
  readonly resolved: ResolvedCharacter;
  readonly levelAfter: number;
  readonly scores: ReadonlyMap<AbilityId, number>;
  /** The feats the character has besides the one taken. */
  readonly held: readonly string[];
  /** The feature that asks for the feat, which counts as had for the prerequisite. */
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

/**
 * What stops the character taking the feat for the choice at the level it will have after
 * gaining the feat: the category, the prerequisite, taking it twice when it is not repeatable.
 */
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
 * Whether the increases of a feat are what its data says: one of its shapes (+2 or +1 and +1 for
 * Ability Score Improvement, +1 for an epic boon or Grappler), on the abilities it names, and
 * none of them wasted against the maximum. A feat with no increase takes none.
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
