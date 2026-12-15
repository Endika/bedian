// Generated from src/application/character/wizard/reducer.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import type { AbilityId, FeatChoiceSpec, RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import {
  nextPointBuyScore,
  pointBuyStatus,
  previousPointBuyScore,
  suggestedSlots,
} from './abilities.ts';
import { catalogueOf, classOf, itemsOfReference } from './catalogue.ts';
import {
  expertiseSelection,
  featureChoices,
  languageSelection,
  masterySelection,
  type Selection,
  skillSelection,
  toolSelection,
} from './classChoices.ts';
import { clearedBy } from './cleared.ts';
import {
  type AbilityMethod,
  emptyFeatDraft,
  type FeatDraft,
  type IncreaseMode,
  type PersonalityDraft,
  type RootChoice,
  type StepId,
  type WizardDraft,
  type WizardState,
} from './draft.ts';
import { budgetOf, chosenPackages, costOf, packageCategories, packagesOf } from './equipment.ts';
import {
  backgroundOf,
  type FeatSource,
  listClassesOf,
  type OriginFeat,
  originFeats,
  proficientSkills,
  SPECIES_SPELL_ABILITIES,
  speciesGivesSpells,
  speciesOf,
} from './origin.ts';
import { classSpellOptions, featSpellOptions, resolveDraft } from './spells.ts';

export type ListField = 'languageIds' | 'skillIds' | 'expertiseSkillIds' | 'toolIds' | 'masteryIds';
export type FeatPickField = 'skillIds' | 'toolIds' | 'cantripIds' | 'spellIds';
export type SpellList = 'cantripIds' | 'preparedIds' | 'spellbookIds';

export type WizardAction =
  | { readonly type: 'go'; readonly step: StepId }
  | { readonly type: 'select-class'; readonly classId: string }
  | { readonly type: 'select-background'; readonly backgroundId: string }
  | { readonly type: 'select-species'; readonly speciesId: string }
  | { readonly type: 'set-species-choice'; readonly choiceId: string; readonly optionId: string }
  | { readonly type: 'set-species-ability'; readonly abilityId: AbilityId }
  | { readonly type: 'set-alignment'; readonly alignmentId: string | null }
  | { readonly type: 'toggle'; readonly field: ListField; readonly id: string }
  | { readonly type: 'set-method'; readonly method: AbilityMethod }
  | { readonly type: 'assign-score'; readonly abilityId: AbilityId; readonly slot: number | null }
  | { readonly type: 'use-suggested-scores' }
  | { readonly type: 'adjust-point-buy'; readonly abilityId: AbilityId; readonly direction: 1 | -1 }
  | { readonly type: 'set-increase-mode'; readonly mode: IncreaseMode }
  | {
      readonly type: 'set-increase';
      readonly which: 'plus-two' | 'plus-one';
      readonly abilityId: AbilityId | null;
    }
  | { readonly type: 'set-background-tool'; readonly itemId: string | null }
  | {
      readonly type: 'pick-feature-option';
      readonly featureId: string;
      readonly choiceId: string;
      readonly optionId: string;
    }
  | {
      readonly type: 'set-feat-field';
      readonly source: FeatSource;
      readonly field: 'listClassId' | 'abilityId';
      readonly value: string;
    }
  | {
      readonly type: 'toggle-feat-pick';
      readonly source: FeatSource;
      readonly field: FeatPickField;
      readonly id: string;
    }
  | { readonly type: 'set-package'; readonly which: 'class' | 'background'; readonly id: string }
  | { readonly type: 'set-category-item'; readonly categoryId: string; readonly itemId: string }
  | { readonly type: 'buy'; readonly itemId: string }
  | { readonly type: 'return'; readonly itemId: string }
  | { readonly type: 'toggle-spell'; readonly list: SpellList; readonly id: string }
  | { readonly type: 'set-name'; readonly name: string }
  | { readonly type: 'set-character-id'; readonly characterId: string }
  | { readonly type: 'set-gender'; readonly gender: GrammaticalGender }
  | {
      readonly type: 'set-personality';
      readonly field: keyof PersonalityDraft;
      readonly text: string;
    };

const without = (ids: readonly string[], id: string): string[] =>
  ids.filter((candidate) => candidate !== id);

const NO_SPELLS = { cantripIds: [], preparedIds: [], spellbookIds: [] } as const;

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

function toggleList(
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

/** The picks of the items a package asks for, without the categories that only the other package uses. */
function withoutCategories(
  items: WizardDraft['categoryItems'],
  gone: readonly string[],
  kept: readonly string[],
): WizardDraft['categoryItems'] {
  return Object.fromEntries(
    Object.entries(items).filter(([id]) => kept.includes(id) || !gone.includes(id)),
  );
}

function selectClass(draft: WizardDraft, classId: string, profile: RuleProfile): WizardDraft {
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

function selectBackground(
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

function selectSpecies(draft: WizardDraft, speciesId: string, profile: RuleProfile): WizardDraft {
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

function setSpeciesChoice(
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

function assignScore(draft: WizardDraft, abilityId: AbilityId, slot: number | null): WizardDraft {
  const slots = Object.fromEntries(
    Object.entries(draft.slots).map(([id, current]) => [
      id,
      slot !== null && current === slot ? null : current,
    ]),
  ) as WizardDraft['slots'];
  return { ...draft, slots: { ...slots, [abilityId]: slot } };
}

function adjustPointBuy(
  draft: WizardDraft,
  abilityId: AbilityId,
  direction: 1 | -1,
  profile: RuleProfile,
): WizardDraft {
  const status = pointBuyStatus(draft, profile);
  const allowed = direction === 1 ? status.canRaise[abilityId] : status.canLower[abilityId];
  if (!allowed) return draft;
  const score = draft.pointBuy[abilityId];
  const next = (direction === 1 ? nextPointBuyScore : previousPointBuyScore)(
    profile,
    score,
  ) as number;
  return { ...draft, pointBuy: { ...draft.pointBuy, [abilityId]: next } };
}

function pickFeatureOption(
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

const featKey = (source: FeatSource) =>
  source === 'background' ? 'backgroundFeat' : 'speciesFeat';

function setFeat(draft: WizardDraft, source: FeatSource, next: FeatDraft): WizardDraft {
  return { ...draft, [featKey(source)]: next };
}

function setFeatField(
  draft: WizardDraft,
  source: FeatSource,
  field: 'listClassId' | 'abilityId',
  value: string,
  profile: RuleProfile,
): WizardDraft {
  const feat = originFeats(draft, profile).find((candidate) => candidate.source === source);
  const { spec } = feat ?? { spec: null };
  if (spec === null || spec.kind !== 'spells') return draft;
  const current = draft[featKey(source)];
  if (field === 'abilityId') {
    return spec.abilityIds.includes(value as AbilityId)
      ? setFeat(draft, source, { ...current, abilityId: value as AbilityId })
      : draft;
  }
  const lists = listClassesOf(source, spec, backgroundOf(profile, draft.backgroundId));
  return current.listClassId === value || !lists.includes(value)
    ? draft
    : setFeat(draft, source, { ...current, listClassId: value, cantripIds: [], spellIds: [] });
}

/** Whether the feat offers this id for the field: a spell of its list, or a skill or a tool it allows. */
function featOffers(
  feat: OriginFeat,
  spec: FeatChoiceSpec,
  field: FeatPickField,
  id: string,
  profile: RuleProfile,
): boolean {
  if (spec.kind === 'spells') {
    const options = featSpellOptions(feat, profile);
    const offered =
      field === 'cantripIds'
        ? options?.cantrips
        : field === 'spellIds'
          ? options?.spells
          : undefined;
    return offered?.some((spell) => spell.id === id) ?? false;
  }
  if (field === 'skillIds') return spec.skills && profile.skills.some((skill) => skill.id === id);
  return (
    field === 'toolIds' &&
    // Stryker disable next-line ConditionalExpression: with no category, no item belongs to it and nothing is offered either
    spec.toolCategoryId !== null &&
    itemsOfReference(profile, { categoryId: spec.toolCategoryId }).some((item) => item.id === id)
  );
}

function toggleFeatPick(
  draft: WizardDraft,
  source: FeatSource,
  field: FeatPickField,
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const feat = originFeats(draft, profile).find((candidate) => candidate.source === source);
  if (feat === undefined || feat.spec === null) return draft;
  const current = draft[featKey(source)];
  if (current[field].includes(id)) {
    return setFeat(draft, source, { ...current, [field]: without(current[field], id) });
  }
  const { spec } = feat;
  const full =
    spec.kind === 'proficiencies'
      ? current.skillIds.length + current.toolIds.length >= spec.count
      : current[field].length >= (field === 'cantripIds' ? spec.cantrips : spec.spells);
  return full || !featOffers(feat, spec, field, id, profile)
    ? draft
    : setFeat(draft, source, { ...current, [field]: [...current[field], id] });
}

function setPackage(
  draft: WizardDraft,
  which: 'class' | 'background',
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const klass = classOf(profile, draft.classId);
  const background = backgroundOf(profile, draft.backgroundId);
  const offered = which === 'class' ? klass?.startingEquipment : background?.equipment;
  if (offered === undefined || !offered.some((candidate) => candidate.id === id)) return draft;
  return which === 'class'
    ? { ...draft, classPackageId: id }
    : { ...draft, backgroundPackageId: id };
}

/** The category of tools the background gives the pick of, which the equipment it gives takes the same tool from. */
function toolCategoryOf(draft: WizardDraft, profile: RuleProfile): string | null {
  const background = backgroundOf(profile, draft.backgroundId);
  return background !== null && 'categoryId' in background.toolProficiency
    ? background.toolProficiency.categoryId
    : null;
}

function setBackgroundTool(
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

function setCategoryItem(
  draft: WizardDraft,
  categoryId: string,
  itemId: string,
  profile: RuleProfile,
): WizardDraft {
  if (!itemsOfReference(profile, { categoryId }).some(({ id }) => id === itemId)) return draft;
  const next = { ...draft, categoryItems: { ...draft.categoryItems, [categoryId]: itemId } };
  return toolCategoryOf(draft, profile) === categoryId
    ? { ...next, backgroundToolId: itemId }
    : next;
}

function buy(draft: WizardDraft, itemId: string, profile: RuleProfile): WizardDraft {
  const item = catalogueOf(profile).find(({ id }) => id === itemId);
  if (item === undefined || item.cost === null) return draft;
  const held = draft.purchases.find((purchase) => purchase.itemId === itemId);
  const purchases =
    held === undefined
      ? [...draft.purchases, { itemId, quantity: item.bundleSize }]
      : draft.purchases.map((purchase) =>
          purchase.itemId === itemId
            ? { ...purchase, quantity: purchase.quantity + item.bundleSize }
            : purchase,
        );
  const next = { ...draft, purchases };
  const klass = classOf(profile, draft.classId);
  const packages = packagesOf(
    chosenPackages(draft, klass, backgroundOf(profile, draft.backgroundId)),
  );
  return costOf(next, profile) <= budgetOf(packages, profile) ? next : draft;
}

function giveBack(draft: WizardDraft, itemId: string, profile: RuleProfile): WizardDraft {
  const item = catalogueOf(profile).find(({ id }) => id === itemId);
  const held = draft.purchases.find((purchase) => purchase.itemId === itemId);
  if (item === undefined || held === undefined) return draft;
  const left = held.quantity - item.bundleSize;
  return {
    ...draft,
    purchases:
      left > 0
        ? draft.purchases.map((purchase) =>
            purchase.itemId === itemId ? { ...purchase, quantity: left } : purchase,
          )
        : draft.purchases.filter((purchase) => purchase.itemId !== itemId),
  };
}

function toggleSpell(
  draft: WizardDraft,
  list: SpellList,
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const resolved = resolveDraft(draft, profile);
  const options = resolved === null ? null : classSpellOptions(resolved, profile);
  if (options === null) return draft;
  const { limits } = options;
  const held = draft.spells[list];
  if (held.includes(id)) {
    const spells = { ...draft.spells, [list]: without(held, id) };
    return {
      ...draft,
      spells:
        list === 'spellbookIds'
          ? { ...spells, preparedIds: without(spells.preparedIds, id) }
          : spells,
    };
  }
  const max =
    {
      cantripIds: limits.cantrips,
      preparedIds: limits.prepared,
      spellbookIds: limits.spellbook,
    }[list] ?? 0;
  const offered =
    list === 'cantripIds'
      ? options.cantrips
      : limits.spellbook !== null && list === 'preparedIds'
        ? options.spells.filter(({ id: spellId }) => draft.spells.spellbookIds.includes(spellId))
        : options.spells;
  if (held.length >= max || !offered.some((spell) => spell.id === id)) return draft;
  return { ...draft, spells: { ...draft.spells, [list]: [...held, id] } };
}

type DraftAction = Exclude<WizardAction, { readonly type: 'go' }>;

function applyToDraft(draft: WizardDraft, action: DraftAction, profile: RuleProfile): WizardDraft {
  switch (action.type) {
    case 'select-class':
      return selectClass(draft, action.classId, profile);
    case 'select-background':
      return selectBackground(draft, action.backgroundId, profile);
    case 'select-species':
      return selectSpecies(draft, action.speciesId, profile);
    case 'set-species-choice':
      return setSpeciesChoice(draft, action.choiceId, action.optionId, profile);
    case 'set-species-ability':
      return speciesGivesSpells(speciesOf(profile, draft.speciesId), draft.speciesChoices) &&
        SPECIES_SPELL_ABILITIES.includes(action.abilityId)
        ? { ...draft, speciesAbility: action.abilityId }
        : draft;
    case 'set-alignment':
      return { ...draft, alignmentId: action.alignmentId };
    case 'toggle':
      return toggleList(draft, action.field, action.id, profile);
    case 'set-method':
      return draft.method === action.method
        ? draft
        : {
            ...draft,
            method: action.method,
            slots: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
          };
    case 'assign-score':
      return assignScore(draft, action.abilityId, action.slot);
    case 'use-suggested-scores': {
      const slots = suggestedSlots(draft.classId, profile);
      return slots === null || draft.method !== 'standard-array' ? draft : { ...draft, slots };
    }
    case 'adjust-point-buy':
      return adjustPointBuy(draft, action.abilityId, action.direction, profile);
    case 'set-increase-mode':
      return { ...draft, increaseMode: action.mode, increasePlusTwo: null, increasePlusOne: null };
    case 'set-increase':
      return setIncrease(draft, action.which, action.abilityId);
    case 'set-background-tool':
      return setBackgroundTool(draft, action.itemId, profile);
    case 'pick-feature-option':
      return pickFeatureOption(draft, action.featureId, action.choiceId, action.optionId, profile);
    case 'set-feat-field':
      return setFeatField(draft, action.source, action.field, action.value, profile);
    case 'toggle-feat-pick':
      return toggleFeatPick(draft, action.source, action.field, action.id, profile);
    case 'set-package':
      return setPackage(draft, action.which, action.id, profile);
    case 'set-category-item':
      return setCategoryItem(draft, action.categoryId, action.itemId, profile);
    case 'buy':
      return buy(draft, action.itemId, profile);
    case 'return':
      return giveBack(draft, action.itemId, profile);
    case 'toggle-spell':
      return toggleSpell(draft, action.list, action.id, profile);
    case 'set-name':
      return { ...draft, name: action.name };
    case 'set-character-id':
      return { ...draft, characterId: action.characterId };
    case 'set-gender':
      return { ...draft, gender: action.gender };
    case 'set-personality':
      return { ...draft, personality: { ...draft.personality, [action.field]: action.text } };
  }
}

function setIncrease(
  draft: WizardDraft,
  which: 'plus-two' | 'plus-one',
  abilityId: AbilityId | null,
): WizardDraft {
  return which === 'plus-two'
    ? {
        ...draft,
        increasePlusTwo: abilityId,
        increasePlusOne: draft.increasePlusOne === abilityId ? null : draft.increasePlusOne,
      }
    : {
        ...draft,
        increasePlusOne: abilityId,
        increasePlusTwo: draft.increasePlusTwo === abilityId ? null : draft.increasePlusTwo,
      };
}

function rootChoiceOf(action: DraftAction): RootChoice | null {
  switch (action.type) {
    case 'select-class':
      return 'class';
    case 'select-background':
      return 'background';
    case 'select-species':
      return 'species';
    default:
      return null;
  }
}

/** The wizard as a state machine: every change of the draft goes through here, and the profile decides what is allowed. */
export function createWizardReducer(profile: RuleProfile) {
  return (state: WizardState, action: WizardAction): WizardState => {
    if (action.type === 'go') {
      return {
        ...state,
        cleared: null,
        step: action.step,
        visited: state.visited.includes(action.step)
          ? state.visited
          : [...state.visited, action.step],
      };
    }
    const draft = applyToDraft(state.draft, action, profile);
    const root = rootChoiceOf(action);
    return {
      ...state,
      draft,
      cleared: root === null ? state.cleared : clearedBy(root, state.draft, draft),
    };
  };
}
