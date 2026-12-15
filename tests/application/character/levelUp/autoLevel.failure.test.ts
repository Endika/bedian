import { expect, test, vi } from 'vitest';
import { levelUpTo } from '../../../../src/application/character/levelUp/autoLevel';
import { fillDraft } from '../../../../src/application/character/wizard/autofill';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import type { Character } from '../../../../src/domain/character/Character';
import { play, profile } from '../wizard/wizardHarness';

const refused = vi.hoisted(() => ({ calls: 0 }));

vi.mock('../../../../src/domain/character/levelUp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../src/domain/character/levelUp')>()),
  applyLevelUp: () => {
    refused.calls += 1;
    return {
      ok: false,
      issues: [{ code: 'subclass-required', subject: 'fighter', severity: 'error' }],
    };
  },
}));

test('the issues of the engine come back as they are, and no further level is tried', () => {
  const draft = play([
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'soldier' },
    { type: 'use-suggested-scores' },
    { type: 'set-name', name: 'X' },
    { type: 'set-gender', gender: 'neutral' },
  ]).draft;
  const character = buildCharacter(fillDraft(draft, profile), profile) as Character;
  expect(levelUpTo(character, profile, 5, null)).toStrictEqual({
    ok: false,
    issues: [{ code: 'subclass-required', subject: 'fighter', severity: 'error' }],
  });
  expect(refused.calls).toBe(1);
});
