import { cleanup, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { StepId } from '../../../../src/application/character/wizard/draft';
import { stepsFor } from '../../../../src/application/character/wizard/steps';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import { play, profile, wizardActions } from '../../../application/character/wizard/wizardHarness';
import { show, touchEverything } from './stepHelpers';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const STEPS: StepId[] = [
  'class',
  'origin',
  'abilities',
  'proficiencies',
  'equipment',
  'spells',
  'identity',
];

/** Between them they open every control of the wizard: no magic, expertise, a spellbook and a pact. */
const HEROES = [
  { klass: 'barbarian', species: 'human', background: 'soldier' },
  { klass: 'rogue', species: 'elf', background: 'acolyte' },
  { klass: 'wizard', species: 'elf', background: 'sage' },
  { klass: 'warlock', species: 'tiefling', background: 'soldier' },
];

describe('every step of the wizard renders, with the options its profile offers', () => {
  test.each(HEROES)(
    '$klass / $species / $background',
    async ({ klass, species, background }) => {
      const actions: WizardAction[] = [
        { type: 'select-class', classId: klass },
        { type: 'select-species', speciesId: species },
        { type: 'select-background', backgroundId: background },
        { type: 'set-gender', gender: 'neutral' },
      ];
      const steps = stepsFor(play(actions).draft, profile);
      for (const step of STEPS.filter((id) => steps.includes(id))) {
        await show(actions, step);
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        touchEverything();
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        cleanup();
      }
    },
    30000,
  );

  test('lists its options in Spanish order', async () => {
    const labels = (selector: string) =>
      [...document.querySelectorAll(selector)].map(({ textContent }) => textContent as string);
    const inOrder = (names: readonly string[]) => {
      expect(names.length).toBeGreaterThan(2);
      expect(names).toStrictEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
    };
    await show(wizardActions, 'class');
    inOrder(labels('input[name="class"] ~ .wz-option-body .wz-option-label'));
    cleanup();
    await show(wizardActions, 'spells');
    inOrder(labels('input[name="cantrips"] ~ .wz-option-body .wz-option-label'));
    cleanup();
    await show([...wizardActions, { type: 'set-package', which: 'class', id: 'b' }], 'equipment');
    inOrder(labels('.wz-shop .wz-shop-name'));
    inOrder(labels('#shop-category option').slice(1));
  });

  test('the full wizard shows its spells with the feat of the background', async () => {
    await show(wizardActions, 'spells');
    expect(screen.getAllByRole('group').length).toBeGreaterThan(2);
  });
});
