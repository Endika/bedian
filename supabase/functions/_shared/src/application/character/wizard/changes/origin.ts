// Generated from src/application/character/wizard/changes/origin.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../../domain/rules/RuleProfile.ts';
import { classOf } from '../catalogue.ts';
import { emptyFeatDraft, type WizardDraft } from '../draft.ts';
import { packageCategories } from '../equipment.ts';
import { backgroundOf, speciesGivesSpells, speciesOf } from '../origin.ts';
import { toolCategoryOf, withoutCategories } from './equipment.ts';

export function selectBackground(
  draft: WizardDraft,
  backgroundId: string,
  profile: RuleProfile,
): WizardDraft {
  const background = backgroundOf(profile, backgroundId);
  if (draft.backgroundId === backgroundId || background === null) return draft;
  const own = packageCategories(backgroundOf(profile, draft.backgroundId)?.equipment ?? []);
  const others = packageCategories(classOf(profile, draft.classId)?.startingEquipment ?? []);
  return {
    ...draft,
    backgroundId,
    increasePlusTwo: null,
    increasePlusOne: null,
    backgroundToolId: null,
    backgroundPackageId: null,
    categoryItems: withoutCategories(draft.categoryItems, own, others),
    purchases: [],
    backgroundFeat: { ...emptyFeatDraft, listClassId: background.originFeatOption },
  };
}

/** The ability of the species spells is kept only while the species or its lineage gives any. */
function withSpeciesAbility(draft: WizardDraft, profile: RuleProfile): WizardDraft {
  const gives = speciesGivesSpells(speciesOf(profile, draft.speciesId), draft.speciesChoices);
  return {
    ...draft,
    speciesAbility: gives ? draft.speciesAbility : null,
  };
}

export function selectSpecies(
  draft: WizardDraft,
  speciesId: string,
  profile: RuleProfile,
): WizardDraft {
  return draft.speciesId === speciesId || speciesOf(profile, speciesId) === null
    ? draft
    : withSpeciesAbility(
        {
          ...draft,
          speciesId,
          speciesChoices: {},
          speciesAbility: null,
          speciesFeat: emptyFeatDraft,
        },
        profile,
      );
}

export function setSpeciesChoice(
  draft: WizardDraft,
  choiceId: string,
  optionId: string,
  profile: RuleProfile,
): WizardDraft {
  const species = speciesOf(profile, draft.speciesId);
  if (species === null || !species.choices.some(({ id }) => id === choiceId)) return draft;
  const changed = draft.speciesChoices[choiceId] !== optionId;
  return withSpeciesAbility(
    {
      ...draft,
      speciesChoices: { ...draft.speciesChoices, [choiceId]: optionId },
      speciesFeat:
        changed && species.choices.some((c) => c.id === choiceId && c.kind === 'feat')
          ? emptyFeatDraft
          : draft.speciesFeat,
    },
    profile,
  );
}

export function setBackgroundTool(
  draft: WizardDraft,
  itemId: string | null,
  profile: RuleProfile,
): WizardDraft {
  const categoryId = toolCategoryOf(draft, profile);
  return {
    ...draft,
    backgroundToolId: itemId,
    categoryItems:
      itemId === null || categoryId === null
        ? draft.categoryItems
        : { ...draft.categoryItems, [categoryId]: itemId },
  };
}
