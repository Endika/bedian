// Generated from src/domain/mechanics/srd/levelUp/pickIssues.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoiceRequest, LevelUpChoice } from '../../../character/Advancement.ts';
import { issue, type ValidationIssue, warning } from '../../../character/ValidationIssue.ts';
import { repeated } from '../../../shared/lists.ts';
import { type ChoiceOf, optionMet, picksFor } from '../featureRequests.ts';
import { proficientSkillIds } from '../proficiencies.ts';
import { offeredSkillIds } from '../skillOffers.ts';
import { featIssues } from './featIssues.ts';
import { type Context, isExpertise, where, wrongCount } from './LevelUpContext.ts';

function skillIssues(
  request: FeatureChoiceRequest,
  choice: ChoiceOf<'skill'>,
  picks: readonly string[],
  { resolved, definition }: Context,
): ValidationIssue[] {
  const proficient = proficientSkillIds(resolved);
  const expertise = isExpertise(choice);
  const offered = offeredSkillIds(choice, resolved, definition);
  const held = expertise ? resolved.character.proficiencies.expertiseSkillIds : [...proficient];
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !offered.includes(id))
      .map((id) =>
        issue(
          expertise && !proficient.has(id) ? 'expertise-not-proficient' : 'skill-not-offered',
          id,
        ),
      ),
    ...[...repeated(picks), ...picks.filter((id) => held.includes(id))].map((id) =>
      expertise ? issue('expertise-duplicate', id) : warning('skill-redundant', id),
    ),
  ];
}

function languageIssues(
  request: FeatureChoiceRequest,
  picks: readonly string[],
  { resolved }: Context,
): ValidationIssue[] {
  const { profile, character } = resolved;
  const known = [
    profile.languageTables.standard.knownByAllId,
    ...character.proficiencies.languageIds,
  ];
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !profile.languages.some((language) => language.id === id))
      .map((id) => issue('language-not-offered', id)),
    ...[...repeated(picks), ...picks.filter((id) => known.includes(id))].map((id) =>
      warning('language-redundant', id),
    ),
  ];
}

function optionIssues(
  request: FeatureChoiceRequest,
  { options }: ChoiceOf<'options'>,
  picks: readonly string[],
  { option }: Context,
): ValidationIssue[] {
  return [
    ...wrongCount(request, picks),
    ...picks
      .filter((id) => !options.some((candidate) => candidate.id === id))
      .map((id) => issue('feature-option-not-offered', id)),
    ...repeated(picks).map((id) => issue('feature-option-duplicate', id)),
    ...options
      .filter((candidate) => picks.includes(candidate.id))
      .filter((candidate) => !optionMet(candidate, option.newLevel, picks))
      .map(({ id }) => issue('feature-option-prerequisite', id)),
  ];
}

export function requestIssues(request: FeatureChoiceRequest, context: Context): ValidationIssue[] {
  const picks = picksFor(context.choice.picks, request);
  const { choice } = request;
  switch (choice.kind) {
    case 'skill':
      return skillIssues(request, choice, picks, context);
    case 'language':
      return languageIssues(request, picks, context);
    case 'options':
      return optionIssues(request, choice, picks, context);
    case 'feat':
      return featIssues(request, choice, picks, context);
  }
}

export function unexpectedIssues(
  requests: readonly FeatureChoiceRequest[],
  { picks, featDetails }: LevelUpChoice,
): ValidationIssue[] {
  const asked = requests.map(where);
  const given = Object.entries(picks).flatMap(([featureId, byChoice]) =>
    Object.keys(byChoice).map((choiceId) => `${featureId}.${choiceId}`),
  );
  const pickedFeats = requests.flatMap((request) => picksFor(picks, request));
  return [
    ...given
      .filter((key) => !asked.includes(key))
      .map((key) => issue('feature-choice-unexpected', key)),
    ...Object.keys(featDetails)
      .filter((featId) => !pickedFeats.includes(featId))
      .map((featId) => issue('feature-choice-unexpected', featId)),
  ];
}
