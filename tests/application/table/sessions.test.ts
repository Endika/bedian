import { describe, expect, test } from 'vitest';
import {
  openSession,
  SESSION_COLUMNS,
  sessionErrorMessage,
  sessionOf,
} from '../../../src/application/table/sessions';

const row = { id: 's1', number: 3, started_at: '2026-12-19T20:00:00Z', ended_at: null };

describe('sessionOf', () => {
  test('reads an open session and a closed one', () => {
    expect(sessionOf(row)).toStrictEqual({
      id: 's1',
      number: 3,
      startedAt: '2026-12-19T20:00:00Z',
      endedAt: null,
    });
    expect(sessionOf({ ...row, ended_at: '2026-12-19T22:00:00Z' }).endedAt).toBe(
      '2026-12-19T22:00:00Z',
    );
  });

  test('ignores what the server says besides', () => {
    expect(
      sessionOf({ ...row, campaign_id: 'c', from_seq: 4, summary_state: 'none' }),
    ).toStrictEqual({ id: 's1', number: 3, startedAt: '2026-12-19T20:00:00Z', endedAt: null });
  });

  test.each([
    ['not an object', 'x'],
    ['null', null],
    ['an array', []],
    ['an id that is not text', { ...row, id: 1 }],
    ['a number that is not whole', { ...row, number: 1.5 }],
    ['a number that is text', { ...row, number: '3' }],
    ['a start that is not text', { ...row, started_at: 0 }],
    ['an end that is neither text nor null', { ...row, ended_at: 5 }],
    ['no end at all', { id: 's1', number: 3, started_at: 'x' }],
  ])('refuses %s', (_name, value) => {
    expect(() => sessionOf(value)).toThrow('mismatch');
  });
});

describe('openSession', () => {
  const closed = { id: 'a', number: 1, startedAt: 'x', endedAt: 'y' };
  const open = { id: 'b', number: 2, startedAt: 'x', endedAt: null };

  test('is the one that has not ended, wherever it is', () => {
    expect(openSession([closed, open])).toBe(open);
    expect(openSession([open, closed])).toBe(open);
  });

  test('is none with no sessions or only closed ones', () => {
    expect(openSession([])).toBeNull();
    expect(openSession([closed])).toBeNull();
  });
});

test('asks for the granted columns by name, never summary_gm and never a star', () => {
  expect(SESSION_COLUMNS).toBe('id, number, started_at, ended_at');
});

test.each([
  ['forbidden', 'Solo quien dirige la mesa puede empezar o cerrar una sesión.'],
  ['not_ready', 'Las sesiones aún no están disponibles en este servidor.'],
  ['network', /cuervos mensajeros/],
  ['unknown', /algo ha fallado/],
] as const)('says %s in plain words', (error, message) => {
  if (typeof message === 'string') expect(sessionErrorMessage(error)).toBe(message);
  else expect(sessionErrorMessage(error)).toMatch(message);
});
