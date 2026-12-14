// Generated from src/domain/mechanics/srd/creationChoices.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoiceRequest } from '../../character/Advancement.ts';
import {
  issue,
  issueIf,
  type ValidationIssue,
  type ValidationIssueCode,
} from '../../character/ValidationIssue.ts';
import type { AbilityId, Feat } from '../../rules/RuleProfile.ts';
import { repeated } from '../../shared/lists.ts';
import { type FeatRequest, featIncreaseIssues, featProblems } from './featPicks.ts';
import { type ChoiceOf, optionMet, picksFor } from './featureRequests.ts';
import type { ResolvedCharacter, ResolvedFeat } from './resolveCharacter.ts';

const keyOf = ({ featureId, choice }: FeatureChoiceRequest): string => `${featureId}.${choice.id}`;

/** The choices of the species that the character has not made. */
export function speciesChoiceIssues({ character, species }: ResolvedCharacter): ValidationIssue[] {
  return species.choices
    .filter(({ id }) => !Object.hasOwn(character.speciesChoices, id))
    .map(({ id }) => issue('species-choice-missing', id));
}

function optionIssues(
  resolved: ResolvedCharacter,
  request: FeatureChoiceRequest,
  { options }: ChoiceOf<'options'>,
): ValidationIssue[] {
  const picks = picksFor(resolved.character.classFeatureChoices, request);
  return [
    ...issueIf(picks.length === 0, 'feature-choice-missing', keyOf(request)),
    ...issueIf(
      picks.length > 0 && picks.length !== request.count,
      'feature-choice-count-mismatch',
      keyOf(request),
    ),
    ...repeated(picks).map((id) => issue('feature-option-duplicate', id)),
    ...options
      .filter((candidate) => picks.includes(candidate.id) && !optionMet(candidate, 1, picks))
      .map(({ id }) => issue('feature-option-prerequisite', id)),
  ];
}

/** The options picked at level 1, and the picks of features the level does not reach. */
export function featureOptionIssues(
  resolved: ResolvedCharacter,
  requests: readonly FeatureChoiceRequest[],
): ValidationIssue[] {
  const asked = requests
    .filter(({ choice }) => choice.kind === 'options' || choice.kind === 'feat')
    .map(keyOf);
  const given = Object.entries(resolved.character.classFeatureChoices).flatMap(
    ([featureId, byChoice]) => Object.keys(byChoice).map((choiceId) => `${featureId}.${choiceId}`),
  );
  return [
    ...given
      .filter((key) => !asked.includes(key))
      .map((key) => issue('feature-choice-unexpected', key)),
    ...requests.flatMap((request) =>
      request.choice.kind === 'options' ? optionIssues(resolved, request, request.choice) : [],
    ),
  ];
}

function classPickIssues(
  resolved: ResolvedCharacter,
  index: number,
  requests: readonly FeatRequest[],
  scores: ReadonlyMap<AbilityId, number>,
): ValidationIssue[] {
  const { selection, feat } = resolved.featSelections[index] as ResolvedFeat;
  const { source } = selection;
  const held = [
    ...resolved.featSelections.filter((_, other) => other !== index).map((other) => other.feat.id),
    resolved.background.originFeat,
    ...resolved.speciesPicks.featIds,
  ];
  const problems: ValidationIssueCode[][] =
    requests.length === 0
      ? [['feat-not-offered']]
      : requests.map((request) =>
          featProblems(feat, request, { resolved, levelAfter: 1, scores, held, gaining: null }),
        );
  return [
    ...issueIf(
      source.classId !== resolved.firstClass.definition.id || source.level !== 1,
      'feat-source-mismatch',
      feat.id,
    ),
    ...(problems.some((codes) => codes.length === 0)
      ? []
      : (problems[0] as ValidationIssueCode[])
    ).map((code) => issue(code, feat.id)),
  ];
}

/**
 * The feats of the character: the ones the level 1 features ask for (a fighting style, or the
 * alternative to it) and the increases of any feat, which at level 1 there are none.
 */
export function featIssues(
  resolved: ResolvedCharacter,
  requests: readonly FeatureChoiceRequest[],
  scores: ReadonlyMap<AbilityId, number>,
): ValidationIssue[] {
  const asked = requests.filter(({ choice }) => choice.kind === 'feat');
  const alternatives = asked.flatMap((request) =>
    picksFor(resolved.character.classFeatureChoices, request),
  );
  const picked = resolved.featSelections;
  const choices = asked.map(({ choice }) => choice as FeatRequest);
  const origin = [resolved.background.originFeat, ...resolved.speciesPicks.featIds];
  return [
    ...repeated(origin)
      .filter((id) => !(resolved.profile.feats.find((feat) => feat.id === id) as Feat).repeatable)
      .map((id) => issue('feat-not-repeatable', id)),
    ...issueIf(
      picked.length + alternatives.length !== asked.length,
      'feature-choice-count-mismatch',
      'feats',
    ),
    ...resolved.featSelections.flatMap(({ selection, feat }, index) => [
      ...classPickIssues(resolved, index, choices, scores),
      ...featIncreaseIssues(feat, selection.abilityIncreases, scores),
    ]),
  ];
}
