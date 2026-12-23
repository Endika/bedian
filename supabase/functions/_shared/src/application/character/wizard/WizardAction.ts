// Generated from src/application/character/wizard/WizardAction.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import type { AbilityId } from '../../../domain/rules/RuleProfile.ts';
import type { ListField } from './changes/classPicks.ts';
import type { FeatPickField } from './changes/originFeats.ts';
import type { SpellList } from './changes/spells.ts';
import type { AbilityMethod, IncreaseMode, PersonalityDraft, StepId } from './draft.ts';
import type { FeatSource } from './origin.ts';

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
