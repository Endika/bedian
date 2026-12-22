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

const SPECIES = ['human', 'elf', 'tiefling'];
const BACKGROUNDS = ['soldier', 'sage', 'acolyte'];

/** Every class with every species and every background, and every two of these together, without going through all the threes. */
const HEROES = profile.classes.flatMap(({ id }, turn) =>
  SPECIES.map((species, at) => ({
    klass: id,
    species,
    background: BACKGROUNDS[(at + turn) % BACKGROUNDS.length] as string,
  })),
);

describe('every step of every class renders, with the options its profile offers', () => {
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

  test('the full wizard shows its spells with the feat of the background', async () => {
    await show(wizardActions, 'spells');
    expect(screen.getAllByRole('group').length).toBeGreaterThan(2);
  });
});
