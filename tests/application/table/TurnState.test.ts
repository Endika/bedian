import { describe, expect, test } from 'vitest';
import {
  IDLE_TURN,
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
    });
  });

  test('reads the other phases', () => {
    const companions = turnStateFromRow({
      ...row,
      phase: 'companions',
      gm_step: null,
      acting_seat_id: 's1',
      busy_until: '2027-05-30T10:02:30+00:00',
    });
    expect(companions?.phase).toBe('companions');
    expect(companions?.actingSeatId).toBe('s1');
    expect(companions?.busyUntil).toBe(Date.parse('2027-05-30T10:02:30Z'));
    expect(turnStateFromRow({ ...row, phase: 'players', gm_step: null })?.phase).toBe('players');
  });

  test.each([
    'unavailable',
    'timeout',
    'invalid_reply',
    'out_of_budget',
    'no_board',
    'not_configured',
  ])('knows the error %s', (error) => {
    expect(turnStateFromRow({ ...row, last_error: error })?.lastError).toBe(error);
  });

  test.each([
    ['an unknown phase', { phase: 'combat' }],
    ['an unknown step', { gm_step: 'robot' }],
    ['an unknown error', { last_error: 'boom' }],
    ['a round that is not a number', { round: '3' }],
    ['a fractional round', { round: 1.5 }],
    ['an instant that is not one', { updated_at: 'ayer' }],
    ['an instant that is a number', { updated_at: 5 }],
    ['an optional instant that is not one', { retry_at: 'ayer' }],
    ['an author that is a number', { opened_by: 7 }],
    ['a game master phase with no step', { gm_step: null }],
    ['a step outside the game master phase', { phase: 'players' }],
  ])('refuses %s', (_name, change) => {
    expect(turnStateFromRow({ ...row, ...change })).toBeNull();
  });

  test('refuses a row with a column more or less than the ones asked for', () => {
    expect(turnStateFromRow({ ...row, lease_id: 'x' })).toBeNull();
    const { updated_at: _gone, ...short } = row;
    expect(turnStateFromRow(short)).toBeNull();
    expect(turnStateFromRow(null)).toBeNull();
    expect(turnStateFromRow([])).toBeNull();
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

  test('is not the players, nor a person answering or reviewing', () => {
    expect(waitsForAi(IDLE_TURN)).toBe(false);
    expect(waitsForAi(turnState({ phase: 'gm', gmStep: 'review' }))).toBe(false);
    expect(waitsForAi(turnState({ phase: 'gm', gmStep: 'person' }))).toBe(false);
  });
});
