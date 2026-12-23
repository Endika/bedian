import { emptyDraft, type WizardState } from '../../../../src/application/character/wizard/draft';
import { createWizardReducer } from '../../../../src/application/character/wizard/reducer';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { srdProfile } from '../../../domain/character/characterFixtures';

export const profile: RuleProfile = await srdProfile();

export const SEED = 20261212;
export const CHARACTER_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

export const freshState = (): WizardState => ({
  draft: emptyDraft(SEED, CHARACTER_ID),
  step: 'class',
  visited: ['class'],
  cleared: null,
});

/** Runs the actions through the reducer of the profile, as the page does. */
export function play(
  actions: readonly WizardAction[],
  from: WizardState = freshState(),
): WizardState {
  const reduce = createWizardReducer(profile);
  return actions.reduce(reduce, from);
}

export const fighterActions: readonly WizardAction[] = [
  { type: 'select-class', classId: 'fighter' },
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'soldier' },
  { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
  { type: 'set-species-choice', choiceId: 'versatile', optionId: 'alert' },
  { type: 'use-suggested-scores' },
  { type: 'set-increase', which: 'plus-two', abilityId: 'str' },
  { type: 'set-increase', which: 'plus-one', abilityId: 'con' },
  { type: 'toggle', field: 'skillIds', id: 'insight' },
  { type: 'toggle', field: 'skillIds', id: 'survival' },
  { type: 'set-background-tool', itemId: 'dice' },
  { type: 'toggle', field: 'languageIds', id: 'elvish' },
  { type: 'toggle', field: 'languageIds', id: 'dwarvish' },
  {
    type: 'pick-feature-option',
    featureId: 'fighter-fighting-style',
    choiceId: 'style',
    optionId: 'archery',
  },
  { type: 'toggle', field: 'masteryIds', id: 'greatsword' },
  { type: 'toggle', field: 'masteryIds', id: 'flail' },
  { type: 'toggle', field: 'masteryIds', id: 'javelin' },
  { type: 'set-package', which: 'class', id: 'a' },
  { type: 'set-package', which: 'background', id: 'a' },
  { type: 'set-name', name: 'Aldara' },
  { type: 'set-gender', gender: 'feminine' },
];

/** A sage wizard: spellbook, prepared spells and the spells of Magic Initiate. */
export const wizardActions: readonly WizardAction[] = [
  { type: 'select-class', classId: 'wizard' },
  { type: 'select-species', speciesId: 'dwarf' },
  { type: 'select-background', backgroundId: 'sage' },
  { type: 'use-suggested-scores' },
  { type: 'set-increase', which: 'plus-two', abilityId: 'int' },
  { type: 'set-increase', which: 'plus-one', abilityId: 'con' },
  { type: 'toggle', field: 'skillIds', id: 'insight' },
  { type: 'toggle', field: 'skillIds', id: 'investigation' },
  { type: 'toggle', field: 'languageIds', id: 'elvish' },
  { type: 'toggle', field: 'languageIds', id: 'gnomish' },
  { type: 'set-feat-field', source: 'background', field: 'abilityId', value: 'int' },
  { type: 'set-package', which: 'class', id: 'a' },
  { type: 'set-package', which: 'background', id: 'a' },
  { type: 'toggle-spell', list: 'cantripIds', id: 'fire-bolt' },
  { type: 'toggle-spell', list: 'cantripIds', id: 'light' },
  { type: 'toggle-spell', list: 'cantripIds', id: 'mage-hand' },
  ...['magic-missile', 'shield', 'sleep', 'detect-magic', 'burning-hands', 'charm-person'].map(
    (id) => ({ type: 'toggle-spell', list: 'spellbookIds', id }) as const,
  ),
  ...['magic-missile', 'shield', 'sleep', 'detect-magic'].map(
    (id) => ({ type: 'toggle-spell', list: 'preparedIds', id }) as const,
  ),
  { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'ray-of-frost' },
  { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'shocking-grasp' },
  { type: 'toggle-feat-pick', source: 'background', field: 'spellIds', id: 'mage-armor' },
  { type: 'set-name', name: 'Orfeo' },
  { type: 'set-gender', gender: 'neutral' },
];
