// Generated from src/domain/mechanics/srd/creationProficiencies.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoiceRequest } from '../../character/Advancement.ts';
import { issue, issueIf, type ValidationIssue, warning } from '../../character/ValidationIssue.ts';
import type { ItemReference } from '../../rules/RuleProfile.ts';
import { repeated, sum } from '../../shared/lists.ts';
import type { ChoiceOf } from './featureRequests.ts';
import { proficientSkillIds } from './proficiencies.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

const skillRequests = (
  requests: readonly FeatureChoiceRequest[],
  expertise: boolean,
): (FeatureChoiceRequest & { readonly choice: ChoiceOf<'skill'> })[] =>
  requests.filter(
    (request): request is FeatureChoiceRequest & { readonly choice: ChoiceOf<'skill'> } =>
      request.choice.kind === 'skill' &&
      (request.choice.pool.source === 'proficient') === expertise,
  );

/** The skills the class gives to pick, with what its level 1 features add: the right number, offered, and not already had from the background or the species. */
export function skillIssues(
  resolved: ResolvedCharacter,
  requests: readonly FeatureChoiceRequest[],
): ValidationIssue[] {
  const { character, firstClass, background, speciesPicks, profile } = resolved;
  const picks = character.proficiencies.skillIds;
  const extra = skillRequests(requests, false);
  const offered = [
    ...firstClass.definition.skillChoices.options,
    ...extra
      .filter(({ choice }) => choice.pool.source === 'any')
      .flatMap(() => profile.skills.map(({ id }) => id)),
  ];
  const taken = [...background.skillProficiencies, ...speciesPicks.skillIds];
  return [
    ...issueIf(
      picks.length !==
        firstClass.definition.skillChoices.count + sum(extra.map(({ count }) => count)),
      'skill-count-mismatch',
      firstClass.definition.id,
    ),
    ...picks.filter((id) => !offered.includes(id)).map((id) => issue('skill-not-offered', id)),
    ...[
      ...repeated(picks),
      ...picks.filter((id) => taken.includes(id)),
      ...speciesPicks.skillIds.filter((id) => background.skillProficiencies.includes(id)),
    ].map((id) => warning('skill-redundant', id)),
  ];
}

/** The expertise of level 1 features: the right number, in skills the character is proficient in, once each. */
export function expertiseIssues(
  resolved: ResolvedCharacter,
  requests: readonly FeatureChoiceRequest[],
): ValidationIssue[] {
  const picks = resolved.character.proficiencies.expertiseSkillIds;
  const asked = skillRequests(requests, true);
  const proficient = proficientSkillIds(resolved);
  const narrowed = (id: string): boolean =>
    asked.some(({ choice }) => choice.pool.skillIds === null || choice.pool.skillIds.includes(id));
  return [
    ...issueIf(
      picks.length !== sum(asked.map(({ count }) => count)),
      'expertise-count-mismatch',
      resolved.firstClass.definition.id,
    ),
    ...picks.filter((id) => !proficient.has(id)).map((id) => issue('expertise-not-proficient', id)),
    ...picks
      .filter((id) => proficient.has(id) && asked.length > 0 && !narrowed(id))
      .map((id) => issue('skill-not-offered', id)),
    ...repeated(picks).map((id) => issue('expertise-duplicate', id)),
  ];
}

const refersTo = (reference: ItemReference, item: { id: string; categories: readonly string[] }) =>
  'itemId' in reference
    ? reference.itemId === item.id
    : item.categories.includes(reference.categoryId);

/**
 * The tools the character picks, each from its own source: those the class lets it pick, the right
 * number among those it offers, and the tool of a category that some backgrounds give in place of
 * a given one, which is one of that category.
 */
export function toolIssues(resolved: ResolvedCharacter): ValidationIssue[] {
  const { character, firstClass, background, profile } = resolved;
  const { toolIds, backgroundToolId } = character.proficiencies;
  const { choices } = firstClass.definition.toolProficiencies;
  const categories = 'categoryId' in background.toolProficiency ? [background.toolProficiency] : [];
  const catalogue = [...profile.items, ...profile.weapons, ...profile.armors];
  const offeredBy = (id: string, sources: readonly ItemReference[]): boolean =>
    catalogue.some(
      (item) => item.id === id && sources.some((reference) => refersTo(reference, item)),
    );
  return [
    ...issueIf(
      toolIds.length !== sum(choices.map(({ count }) => count)),
      'tool-count-mismatch',
      firstClass.definition.id,
      sum(choices.map(({ count }) => count)),
    ),
    ...toolIds
      .filter(
        (id) =>
          !offeredBy(
            id,
            choices.flatMap(({ from }) => from),
          ),
      )
      .map((id) => issue('tool-not-offered', id)),
    ...[...repeated(toolIds), ...toolIds.filter((id) => id === backgroundToolId)].map((id) =>
      warning('tool-redundant', id),
    ),
    ...categories.flatMap((reference) =>
      backgroundToolId === null
        ? [issue('background-tool-mismatch', reference.categoryId)]
        : issueIf(!offeredBy(backgroundToolId, [reference]), 'tool-not-offered', backgroundToolId),
    ),
    ...issueIf(
      categories.length === 0 && backgroundToolId !== null,
      'background-tool-mismatch',
      backgroundToolId as string,
    ),
  ];
}

/** The languages: those of the standard table, as many as the profile says, and those its level 1 features add, none known already. */
export function languageIssues(
  resolved: ResolvedCharacter,
  requests: readonly FeatureChoiceRequest[],
): ValidationIssue[] {
  const { character, profile } = resolved;
  const { standard } = profile.languageTables;
  const picks = character.proficiencies.languageIds;
  const extra = sum(
    requests.filter(({ choice }) => choice.kind === 'language').map(({ count }) => count),
  );
  const fromTable = [standard.knownByAllId, ...standard.rows.map(({ languageId }) => languageId)];
  const outside = picks.filter((id) => !fromTable.includes(id));
  return [
    ...issueIf(
      picks.length !== standard.chosenCount + extra,
      'language-count-mismatch',
      'languages',
    ),
    ...outside.filter(() => outside.length > extra).map((id) => issue('language-not-offered', id)),
    ...[...repeated(picks), ...picks.filter((id) => id === standard.knownByAllId)].map((id) =>
      warning('language-redundant', id),
    ),
  ];
}
