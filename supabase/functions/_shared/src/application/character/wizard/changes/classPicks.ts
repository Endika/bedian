// Generated from src/application/character/wizard/changes/classPicks.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../../domain/rules/RuleProfile.ts';
import { classOf } from '../catalogue.ts';
import {
  expertiseSelection,
  featureChoices,
  languageSelection,
  masterySelection,
  type Selection,
  skillSelection,
  toolSelection,
} from '../classChoices.ts';
import type { WizardDraft } from '../draft.ts';
import { packageCategories } from '../equipment.ts';
import { backgroundOf, proficientSkills } from '../origin.ts';
import { withoutCategories } from './equipment.ts';
import { NO_SPELLS } from './spells.ts';
import { without } from './without.ts';

export type ListField = 'languageIds' | 'skillIds' | 'expertiseSkillIds' | 'toolIds' | 'masteryIds';

/** What a list of the draft may hold, from the class the draft has; null while there is no class. */
export function selectionOf(
  field: ListField,
  draft: WizardDraft,
  profile: RuleProfile,
): Selection | null {
  const klass = classOf(profile, draft.classId);
  if (field === 'languageIds') return languageSelection(klass, profile);
  if (klass === null) return null;
  switch (field) {
    case 'skillIds':
      return skillSelection(klass, profile);
    case 'expertiseSkillIds':
      return expertiseSelection(klass, proficientSkills(draft, profile));
    case 'toolIds':
      return toolSelection(klass, profile);
    case 'masteryIds':
      return masterySelection(klass, profile);
  }
}

/** Whether one more language fits: the standard table has no limit besides the count, other languages only as many as the class grants. */
function languageFits(draft: WizardDraft, profile: RuleProfile, id: string): boolean {
  const { table, outsideTable } = languageSelection(classOf(profile, draft.classId), profile);
  const used = draft.languageIds.filter((language) => !table.includes(language)).length;
  return table.includes(id) || used < outsideTable;
}

export function toggleList(
  draft: WizardDraft,
  field: ListField,
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const selection = selectionOf(field, draft, profile);
  if (selection === null) return draft;
  const held = draft[field];
  if (held.includes(id)) {
    const removed = { ...draft, [field]: without(held, id) };
    return field === 'skillIds'
      ? { ...removed, expertiseSkillIds: without(draft.expertiseSkillIds, id) }
      : removed;
  }
  const fits = field !== 'languageIds' || languageFits(draft, profile, id);
  return selection.offered.includes(id) && held.length < selection.max && fits
    ? { ...draft, [field]: [...held, id] }
    : draft;
}

export function selectClass(
  draft: WizardDraft,
  classId: string,
  profile: RuleProfile,
): WizardDraft {
  if (draft.classId === classId || classOf(profile, classId) === null) return draft;
  const own = packageCategories(classOf(profile, draft.classId)?.startingEquipment ?? []);
  const others = packageCategories(backgroundOf(profile, draft.backgroundId)?.equipment ?? []);
  return {
    ...draft,
    classId,
    skillIds: [],
    expertiseSkillIds: [],
    toolIds: [],
    featureChoices: {},
    masteryIds: [],
    classPackageId: null,
    categoryItems: withoutCategories(draft.categoryItems, own, others),
    purchases: [],
    spells: NO_SPELLS,
  };
}

export function pickFeatureOption(
  draft: WizardDraft,
  featureId: string,
  choiceId: string,
  optionId: string,
  profile: RuleProfile,
): WizardDraft {
  const klass = classOf(profile, draft.classId);
  if (klass === null) return draft;
  const view = featureChoices(klass, draft, profile).find(
    (candidate) => candidate.featureId === featureId && candidate.choiceId === choiceId,
  );
  if (view === undefined) return draft;
  const held = Object.hasOwn(draft.featureChoices, featureId)
    ? (draft.featureChoices[featureId] as Record<string, readonly string[]>)
    : {};
  const picks = Object.hasOwn(held, choiceId) ? (held[choiceId] as readonly string[]) : [];
  const store = (ids: readonly string[]): WizardDraft => ({
    ...draft,
    featureChoices: { ...draft.featureChoices, [featureId]: { ...held, [choiceId]: ids } },
  });
  if (view.kind === 'feat') {
    const known = [...view.feats.map(({ id }) => id), ...view.alternatives.map(({ id }) => id)];
    return known.includes(optionId) ? store([optionId]) : draft;
  }
  if (!view.options.some(({ id }) => id === optionId)) return draft;
  if (picks.includes(optionId)) return store(without(picks, optionId));
  if (view.count === 1) return store([optionId]);
  return picks.length < view.count ? store([...picks, optionId]) : draft;
}
