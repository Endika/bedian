// Generated from src/domain/mechanics/srd/featChoices.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatChoices } from '../../character/Character.ts';
import { issue, issueIf, type ValidationIssue, warning } from '../../character/ValidationIssue.ts';
import type { Feat, FeatChoiceSpec } from '../../rules/RuleProfile.ts';
import { repeated } from '../../shared/lists.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';
import { listProblems } from './spellRules.ts';

type Spec<K extends FeatChoiceSpec['kind']> = Extract<FeatChoiceSpec, { kind: K }>;
type Picked<K extends FeatChoices['kind']> = Extract<FeatChoices, { kind: K }>;

interface Taken {
  readonly feat: Feat;
  readonly choices: FeatChoices | null;
}

const takenBy = ({ originFeats, featSelections }: ResolvedCharacter): Taken[] => [
  ...originFeats,
  ...featSelections.map(({ feat, selection }) => ({ feat, choices: selection.choices })),
];

const proficienciesOf = (taken: readonly Taken[]): Picked<'proficiencies'>[] =>
  taken.flatMap(({ choices }) =>
    choices !== null && choices.kind === 'proficiencies' ? [choices] : [],
  );

/** The skills and the tools the feats of the character gave it, whoever took them. */
export function featProficiencies(resolved: ResolvedCharacter): {
  readonly skillIds: string[];
  readonly toolIds: string[];
} {
  const picked = proficienciesOf(takenBy(resolved));
  return {
    skillIds: picked.flatMap(({ skillIds }) => skillIds),
    toolIds: picked.flatMap(({ toolIds }) => toolIds),
  };
}

/** The spells the feats of the character gave, by feat. */
export function featSpells(
  resolved: ResolvedCharacter,
): { readonly featId: string; readonly choices: Picked<'spells'> }[] {
  return takenBy(resolved).flatMap(({ feat, choices }) =>
    choices !== null && choices.kind === 'spells' ? [{ featId: feat.id, choices }] : [],
  );
}

/** What was picked for a feat of the species when the species gives none. */
function speciesFeatIssues({ speciesPicks, character }: ResolvedCharacter): ValidationIssue[] {
  return issueIf(
    speciesPicks.featIds.length === 0 && character.originFeats.species !== null,
    'feat-choices-unexpected',
    'species',
  );
}

function spellChoiceIssues(
  spec: Spec<'spells'>,
  picked: Picked<'spells'>,
  resolved: ResolvedCharacter,
): ValidationIssue[] {
  const { profile } = resolved;
  const { listClassId, abilityId, cantripIds, spellIds } = picked;
  return [
    ...issueIf(!spec.listClassIds.includes(listClassId), 'feat-choice-not-offered', listClassId),
    ...issueIf(!spec.abilityIds.includes(abilityId), 'feat-choice-not-offered', abilityId),
    ...issueIf(
      cantripIds.length !== spec.cantrips,
      'feat-choice-count-mismatch',
      'cantrips',
      spec.cantrips,
    ),
    ...issueIf(
      spellIds.length !== spec.spells,
      'feat-choice-count-mismatch',
      'spells',
      spec.spells,
    ),
    ...listProblems(cantripIds, { listClassId, maxLevel: 0, cantrips: true }, profile),
    ...listProblems(spellIds, { listClassId, maxLevel: spec.spellLevel, cantrips: false }, profile),
  ];
}

function proficiencyChoiceIssues(
  spec: Spec<'proficiencies'>,
  { skillIds, toolIds }: Picked<'proficiencies'>,
  resolved: ResolvedCharacter,
): ValidationIssue[] {
  const { profile } = resolved;
  const catalogue = [...profile.items, ...profile.weapons, ...profile.armors];
  const offeredTool = (id: string): boolean =>
    catalogue.some(
      (item) => item.id === id && item.categories.includes(spec.toolCategoryId as string),
    );
  return [
    ...issueIf(
      skillIds.length + toolIds.length !== spec.count,
      'feat-choice-count-mismatch',
      'proficiencies',
      spec.count,
    ),
    ...skillIds.filter(() => !spec.skills).map((id) => issue('skill-not-offered', id)),
    ...toolIds.filter((id) => !offeredTool(id)).map((id) => issue('tool-not-offered', id)),
  ];
}

/** The proficiencies a feat gave that the character had already, or that another pick of the feats gave. */
function redundantIssues(resolved: ResolvedCharacter, taken: readonly Taken[]): ValidationIssue[] {
  const { character, background, speciesPicks } = resolved;
  const skills = [
    ...background.skillProficiencies,
    ...speciesPicks.skillIds,
    ...character.proficiencies.skillIds,
  ];
  const backgroundTool =
    'itemId' in background.toolProficiency
      ? background.toolProficiency.itemId
      : character.proficiencies.backgroundToolId;
  const tools: (string | null)[] = [...character.proficiencies.toolIds, backgroundTool];
  return proficienciesOf(taken).flatMap(({ skillIds, toolIds }) => {
    const found = [
      ...[...repeated(skillIds), ...skillIds.filter((id) => skills.includes(id))].map((id) =>
        warning('skill-redundant', id),
      ),
      ...[...repeated(toolIds), ...toolIds.filter((id) => tools.includes(id))].map((id) =>
        warning('tool-redundant', id),
      ),
    ];
    skills.push(...skillIds);
    tools.push(...toolIds);
    return found;
  });
}

function choiceIssues(
  feat: Feat,
  choices: FeatChoices | null,
  resolved: ResolvedCharacter,
): ValidationIssue[] {
  const { choices: spec } = feat;
  if (spec === null) {
    return issueIf(choices !== null, 'feat-choices-unexpected', feat.id);
  }
  if (choices === null) {
    return [issue('feat-choices-missing', feat.id)];
  }
  if (choices.kind === 'spells' && spec.kind === 'spells') {
    return spellChoiceIssues(spec, choices, resolved);
  }
  if (choices.kind === 'proficiencies' && spec.kind === 'proficiencies') {
    return proficiencyChoiceIssues(spec, choices, resolved);
  }
  return [issue('feat-choices-mismatch', feat.id)];
}

/** A feat that is taken again for another list of spells, not for the same one. */
function repeatedListIssues(taken: readonly Taken[]): ValidationIssue[] {
  return [...new Set(taken.map(({ feat }) => feat.id))].flatMap((featId) =>
    repeated(
      taken.flatMap(({ feat, choices }) =>
        feat.id === featId && choices !== null && choices.kind === 'spells'
          ? [choices.listClassId]
          : [],
      ),
    ).map((listClassId) => issue('feat-choice-repeated', listClassId)),
  );
}

/**
 * What the character picked for its feats: the origin feats are those the background and the
 * species give, each has what its data asks for (spells of one list and an ability, or
 * proficiencies of the kinds it allows) and a feat taken again takes another list.
 */
export function featChoiceIssues(resolved: ResolvedCharacter): ValidationIssue[] {
  const taken = takenBy(resolved);
  return [
    ...speciesFeatIssues(resolved),
    ...taken.flatMap(({ feat, choices }) => choiceIssues(feat, choices, resolved)),
    ...repeatedListIssues(taken),
    ...redundantIssues(resolved, taken),
  ];
}
