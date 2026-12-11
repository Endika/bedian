import { describe, expect, test } from 'vitest';
import { stepStatuses, stepsFor } from '../../../../src/application/character/wizard/steps';
import type { WizardIssue } from '../../../../src/application/character/wizard/validate';
import { freshState, play, profile } from './wizardHarness';

const base = [
  { type: 'select-species', speciesId: 'human' },
  { type: 'select-background', backgroundId: 'soldier' },
] as const;

describe('the steps of a character', () => {
  test('a caster has the spells step even when no feat gives spells', () => {
    const wizard = play([{ type: 'select-class', classId: 'wizard' }, ...base]);
    expect(stepsFor(wizard.draft, profile)).toContain('spells');
  });

  test('a class that does not cast, with no feat of spells, has none', () => {
    const fighter = play([{ type: 'select-class', classId: 'fighter' }, ...base]);
    expect(stepsFor(fighter.draft, profile)).not.toContain('spells');
  });

  test('a feat that gives something else than spells does not open it', () => {
    const skilled = play([
      { type: 'select-class', classId: 'fighter' },
      ...base,
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
    ]);
    expect(stepsFor(skilled.draft, profile)).not.toContain('spells');
  });
});

describe('the status of the steps', () => {
  const steps = stepsFor(freshState().draft, profile);
  const state = {
    ...freshState(),
    step: 'identity' as const,
    visited: ['class', 'origin'] as const,
  };
  const issue = (code: WizardIssue['code'], severity: WizardIssue['severity']): WizardIssue => ({
    code,
    subject: 'x',
    severity,
  });

  test('a warning does not make a visited step invalid', () => {
    const statuses = stepStatuses({ ...state, visited: [...state.visited] }, steps, [
      issue('language-redundant', 'warning'),
    ]);
    expect(statuses.origin).toBe('complete');
  });

  test('an error makes the step it belongs to invalid, and only that one', () => {
    const statuses = stepStatuses({ ...state, visited: [...state.visited] }, steps, [
      issue('language-count-mismatch', 'error'),
    ]);
    expect(statuses.origin).toBe('invalid');
    expect(statuses.class).toBe('complete');
  });
});
