import { expect, test } from 'vitest';
import {
  DRAFT_ACTION,
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../../../src/domain/campaign/dossier/draftRequest';

test('a request for a dossier has these limits and this action', () => {
  expect(MAX_REQUEST_LENGTH).toBe(500);
  expect(MAX_PLAYERS).toBe(12);
  expect(MAX_CHARACTER_LEVEL).toBe(20);
  expect(DRAFT_ACTION).toBe('draft-dossier');
});
