import { describe, expect, test } from 'vitest';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import { validateDraft } from '../../../../src/application/character/wizard/validate';
import { fighterActions, play, profile, wizardActions } from './wizardHarness';

const codes = (state: ReturnType<typeof play>) =>
  validateDraft(state.draft, profile).map(({ code, subject }) => `${code}:${subject}`);

describe('a complete draft', () => {
  test('the fighter has nothing left to fix', () => {
    expect(codes(play(fighterActions))).toEqual([]);
  });

  test('the wizard has nothing left to fix', () => {
    const state = play(wizardActions);
    expect(codes(state)).toEqual([]);
    expect(buildCharacter(state.draft, profile)?.spells.byClass.wizard?.spellbookIds).toHaveLength(
      6,
    );
  });
});
