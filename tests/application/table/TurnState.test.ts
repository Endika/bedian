import { describe, expect, test } from 'vitest';
import {
  TURN_COLUMNS,
  turnStateFromRow,
  waitsForAi,
} from '../../../src/application/table/TurnState';
import { turnState } from '../../fakes/fakeTurn';

const row = {
  round: 3,
  phase: 'gm',
  gm_step: 'ai',
  opened_by: 'u1',
  acting_seat_id: null,
  attempts: 1,
  retry_at: '2027-05-30T10:00:10+00:00',
  last_error: 'timeout',
  busy_until: null,
  updated_at: '2027-05-30T10:00:00+00:00',
  doing: 'moving',
  step: 2,
  max_steps: 6,
};

describe('turnStateFromRow', () => {
  test('reads a row as the table keeps it, with the instants in milliseconds', () => {
    expect(turnStateFromRow(row)).toStrictEqual({
      round: 3,
      phase: 'gm',
      gmStep: 'ai',
      openedBy: 'u1',
      actingSeatId: null,
      attempts: 1,
      retryAt: Date.parse('2027-05-30T10:00:10Z'),
      lastError: 'timeout',
      busyUntil: null,
      updatedAt: Date.parse('2027-05-30T10:00:00Z'),
      progress: { doing: 'moving', step: 2, maxSteps: 6 },
    });
  });

  test.each(['doing', 'step', 'max_steps'])('has no progress without its %s', (column) => {
    expect(turnStateFromRow({ ...row, [column]: null })?.progress).toBeNull();
  });

  test.each(['out_of_budget'])('knows the error %s', (error) => {
    expect(turnStateFromRow({ ...row, last_error: error })?.lastError).toBe(error);
  });

  test.each([
    ['an instant that is a number', { updated_at: 5 }],
    ['a game master phase with no step', { gm_step: null }],
    ['a deed it does not know', { doing: 'plotting' }],
  ])('refuses %s', (_name, change) => {
    expect(turnStateFromRow({ ...row, ...change })).toBeNull();
  });

  test('asks for exactly the columns it reads, and never the lease', () => {
    expect(TURN_COLUMNS.split(', ').sort()).toStrictEqual(Object.keys(row).sort());
    expect(TURN_COLUMNS).not.toContain('lease');
  });
});

describe('waitsForAi', () => {
  test('is the game master step of the AI and the companions', () => {
    expect(waitsForAi(turnState({ phase: 'gm', gmStep: 'ai' }))).toBe(true);
    expect(waitsForAi(turnState({ phase: 'companions' }))).toBe(true);
  });
});
