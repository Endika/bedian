import { fireEvent, screen } from '@testing-library/preact';
import type { StepId } from '../../../../src/application/character/wizard/draft';
import { saveDraft } from '../../../../src/application/character/wizard/draftStorage';
import { stepsFor } from '../../../../src/application/character/wizard/steps';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { play, profile } from '../../../application/character/wizard/wizardHarness';
import { createFakeAuth } from '../../../fakes/fakeAuth';
import { createFakeProfiles } from '../../../fakes/fakeProfiles';
import { renderApp } from '../../renderApp';

export async function show(
  actions: readonly WizardAction[],
  step: StepId,
  using: RuleProfile = profile,
) {
  const state = { ...play(actions), step };
  saveDraft(localStorage, state, 'user-ana@example.com');
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  renderApp('/bedian/personajes/nuevo', { auth, profiles: createFakeProfiles(using) });
  await screen.findByRole('heading', {
    level: 2,
    name: new RegExp(`^${stepsFor(state.draft, profile).indexOf(step) + 1}\\. `),
  });
}

/** Touches every control of the step, as a person trying everything would. */
export function touchEverything() {
  const main = document.querySelector('.wz-main') as HTMLElement;
  for (const control of main.querySelectorAll<HTMLInputElement>(
    'input[type=radio], input[type=checkbox]',
  )) {
    fireEvent.click(control);
    fireEvent.click(control);
  }
  for (const select of main.querySelectorAll<HTMLSelectElement>('select')) {
    for (const option of [...select.options].reverse()) {
      fireEvent.change(select, { target: { value: option.value } });
    }
  }
  for (const input of main.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[type=text], textarea',
  )) {
    fireEvent.input(input, { target: { value: 'Texto' } });
  }
  for (const button of main.querySelectorAll<HTMLButtonElement>('button[aria-label]')) {
    fireEvent.click(button);
    fireEvent.click(button);
  }
  for (const summary of main.querySelectorAll('summary')) fireEvent.click(summary);
}
