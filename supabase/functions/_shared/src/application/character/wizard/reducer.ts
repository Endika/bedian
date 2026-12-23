// Generated from src/application/character/wizard/reducer.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { suggestedSlots } from './abilities.ts';
import { pickFeatureOption, selectClass, toggleList } from './changes/classPicks.ts';
import { buy, giveBack, setCategoryItem, setPackage } from './changes/equipment.ts';
import {
  selectBackground,
  selectSpecies,
  setBackgroundTool,
  setSpeciesChoice,
} from './changes/origin.ts';
import { setFeatField, toggleFeatPick } from './changes/originFeats.ts';
import { adjustPointBuy, assignScore, setIncrease } from './changes/scores.ts';
import { toggleSpell } from './changes/spells.ts';
import { clearedBy } from './cleared.ts';
import type { RootChoice, WizardDraft, WizardState } from './draft.ts';
import { SPECIES_SPELL_ABILITIES, speciesGivesSpells, speciesOf } from './origin.ts';
import type { WizardAction } from './WizardAction.ts';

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
