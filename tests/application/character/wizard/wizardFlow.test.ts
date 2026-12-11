import { describe, expect, test } from 'vitest';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import { previewDraft } from '../../../../src/application/character/wizard/preview';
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

  test('the sheet shows the numbers of the fighter', () => {
    const { character, stats } = previewDraft(play(fighterActions).draft, profile);
    expect(character?.name).toBe('Aldara');
    expect(stats?.maxHitPoints).toBe(12);
    expect(stats?.armorClass).toEqual({ value: 16, source: 'armor' });
  });

  test('an empty draft has no character and no sheet', () => {
    const empty = play([]);
    expect(previewDraft(empty.draft, profile)).toEqual({ character: null, stats: null });
    expect(codes(empty)).toEqual([
      'no-class:class',
      'unknown-species:species',
      'unknown-background:background',
      'name-missing:name',
      'gender-missing:gender',
    ]);
  });
});
