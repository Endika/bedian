// Generated from src/application/character/wizard/origin.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  AbilityId,
  Background,
  Feat,
  FeatChoiceSpec,
  RuleProfile,
  Species,
  SpeciesChoice,
} from '../../../domain/rules/RuleProfile.ts';
import { featOf } from './catalogue.ts';
import type { FeatDraft, WizardDraft } from './draft.ts';

export type FeatSource = 'background' | 'species';

export interface OriginFeat {
  readonly source: FeatSource;
  readonly feat: Feat;
  readonly spec: FeatChoiceSpec | null;
  readonly draft: FeatDraft;
}

export const speciesOf = (profile: RuleProfile, id: string | null): Species | null =>
  profile.species.find((candidate) => candidate.id === id) ?? null;

export const backgroundOf = (profile: RuleProfile, id: string | null): Background | null =>
  profile.backgrounds.find((candidate) => candidate.id === id) ?? null;

type FeatChoice = Extract<SpeciesChoice, { kind: 'feat' }>;

const speciesFeatChoice = (species: Species): FeatChoice | null =>
  (species.choices.find((choice) => choice.kind === 'feat') as FeatChoice | undefined) ?? null;

/** The origin feats of the character: the one of its background and the one its species lets it pick. */
export function originFeats(draft: WizardDraft, profile: RuleProfile): OriginFeat[] {
  const background = backgroundOf(profile, draft.backgroundId);
  const species = speciesOf(profile, draft.speciesId);
  const fromSpecies = species === null ? null : speciesFeatChoice(species);
  const speciesFeatId = fromSpecies === null ? undefined : draft.speciesChoices[fromSpecies.id];
  const found: OriginFeat[] = [];
  if (background !== null) {
    const feat = featOf(profile, background.originFeat);
    found.push({ source: 'background', feat, spec: feat.choices, draft: draft.backgroundFeat });
  }
  if (speciesFeatId !== undefined) {
    const feat = featOf(profile, speciesFeatId);
    found.push({ source: 'species', feat, spec: feat.choices, draft: draft.speciesFeat });
  }
  return found;
}

/** The lists a feat of spells may take its spells from, as the background narrows them. */
export function listClassesOf(
  source: FeatSource,
  spec: Extract<FeatChoiceSpec, { kind: 'spells' }>,
  background: Background | null,
): readonly string[] {
  return source === 'background' && background !== null && background.originFeatOption !== null
    ? [background.originFeatOption]
    : spec.listClassIds;
}

export const skillOfSpecies = (species: Species | null, draft: WizardDraft): string[] =>
  species === null
    ? []
    : species.choices.flatMap((choice) =>
        choice.kind === 'skill' && Object.hasOwn(draft.speciesChoices, choice.id)
          ? [draft.speciesChoices[choice.id] as string]
          : [],
      );

/** Whether the species or its lineage gives spells, which then use an ability picked with the species. */
export function speciesGivesSpells(
  species: Species | null,
  choices: WizardDraft['speciesChoices'],
): boolean {
  return (
    species !== null &&
    (species.spells.length > 0 ||
      species.choices.some(
        (choice) =>
          choice.kind === 'lineage' &&
          choice.options.some(({ id, spells }) => id === choices[choice.id] && spells.length > 0),
      ))
  );
}

/** The abilities the spells of a species may use. */
export const SPECIES_SPELL_ABILITIES: readonly AbilityId[] = ['int', 'wis', 'cha'];

/** What the draft picked for a choice of the species, or null while it has not. */
export const speciesChoiceValue = (draft: WizardDraft, choiceId: string): string | null =>
  Object.hasOwn(draft.speciesChoices, choiceId) ? (draft.speciesChoices[choiceId] as string) : null;

/** The skills the character is proficient in so far: its background, the species, its class picks and the feats. */
export function proficientSkills(draft: WizardDraft, profile: RuleProfile): string[] {
  const background = backgroundOf(profile, draft.backgroundId);
  return [
    ...new Set([
      ...(background === null ? [] : background.skillProficiencies),
      ...skillOfSpecies(speciesOf(profile, draft.speciesId), draft),
      ...draft.skillIds,
      ...draft.backgroundFeat.skillIds,
      ...draft.speciesFeat.skillIds,
    ]),
  ];
}
