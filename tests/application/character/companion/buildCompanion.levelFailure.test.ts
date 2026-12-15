import { expect, test, vi } from 'vitest';
import {
  buildCompanion,
  readChoices,
} from '../../../../src/application/character/companion/buildCompanion';
import { COMPANION_ID, RAW_CLERIC } from '../../campaign/companion/companionFixtures';
import { profile } from '../wizard/wizardHarness';

vi.mock('../../../../src/application/character/levelUp/autoLevel', () => ({
  levelUpTo: () => ({
    ok: false,
    issues: [{ code: 'subclass-required', subject: 'cleric', severity: 'error' }],
  }),
}));

test('what the level-up refuses is an issue of the level, with its subject as the detail', () => {
  const read = readChoices(RAW_CLERIC, profile) as Extract<
    ReturnType<typeof readChoices>,
    { ok: true }
  >;
  const built = buildCompanion(read.choices, profile, 3, () => COMPANION_ID);
  expect(built).toStrictEqual({
    ok: false,
    issues: [{ path: 'level', reason: 'subclass-required', detail: 'cleric' }],
  });
});
