import { cleanup, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { StepId } from '../../../../src/application/character/wizard/draft';
import type { WizardAction } from '../../../../src/application/character/wizard/reducer';
import { stepsFor } from '../../../../src/application/character/wizard/steps';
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

describe('every step of every class renders, with the options its profile offers', () => {
  for (const klass of profile.classes) {
    for (const species of ['human', 'elf', 'tiefling']) {
      for (const background of ['soldier', 'sage', 'acolyte']) {
        test(`${klass.id} / ${species} / ${background}`, async () => {
          const actions: WizardAction[] = [
            { type: 'select-class', classId: klass.id },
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
        }, 30000);
      }
    }
  }

  test('the full wizard shows its spells with the feat of the background', async () => {
    await show(wizardActions, 'spells');
    expect(screen.getAllByRole('group').length).toBeGreaterThan(2);
  });
});
