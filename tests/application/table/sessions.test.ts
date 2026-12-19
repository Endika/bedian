import { describe, expect, test } from 'vitest';
import type { GameSession } from '../../../src/application/table/SessionGateway';
import {
  lastClosed,
  openSession,
  SESSION_COLUMNS,
  SUMMARY_MAX_LENGTH,
  sessionErrorMessage,
  sessionOf,
  summaryNotice,
} from '../../../src/application/table/sessions';

const row = { id: 's1', number: 3, started_at: '2026-12-19T20:00:00Z', ended_at: null };

describe('sessionOf', () => {
  test('reads an open session and a closed one', () => {
    expect(sessionOf(row)).toStrictEqual({
      id: 's1',
      number: 3,
      startedAt: '2026-12-19T20:00:00Z',
      endedAt: null,
      summary: null,
      summaryState: 'none',
      summaryReason: null,
      summaryByHand: false,
    });
    expect(sessionOf({ ...row, ended_at: '2026-12-19T22:00:00Z' }).endedAt).toBe(
      '2026-12-19T22:00:00Z',
    );
  });

  test('ignores what the server says besides', () => {
    expect(
      sessionOf({ ...row, campaign_id: 'c', from_seq: 4, summary_state: 'none' }),
    ).toStrictEqual({ ...sessionOf(row), summaryState: 'none' });
  });

  test('reads the summaries of a closed session', () => {
    expect(
      sessionOf({
        ...row,
        ended_at: 'y',
        summary: 'Para el grupo.',
        summary_state: 'failed',
        summary_error: 'timeout',
        summary_by_hand: true,
      }),
    ).toMatchObject({
      summary: 'Para el grupo.',
      summaryState: 'failed',
      summaryReason: 'timeout',
      summaryByHand: true,
    });
  });

  test.each(['none', 'pending', 'ready', 'failed', 'empty'])('knows the state %s', (state) => {
    expect(sessionOf({ ...row, summary_state: state }).summaryState).toBe(state);
  });

  test.each([
    'out_of_budget',
    'unavailable',
    'timeout',
    'invalid_reply',
    'not_configured',
    'too_long',
  ])('knows the reason %s', (reason) => {
    expect(sessionOf({ ...row, summary_error: reason }).summaryReason).toBe(reason);
  });

  test('a server without the summaries yet leaves their fields out, and a null one has no reason', () => {
    expect(sessionOf({ ...row, summary: null, summary_error: null })).toMatchObject({
      summary: null,
      summaryReason: null,
    });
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
    ['a summary that is not text', { ...row, summary: 4 }],
    ['a state it does not know', { ...row, summary_state: 'later' }],
    ['a state that is null', { ...row, summary_state: null }],
    ['a reason it does not know', { ...row, summary_error: 'sad' }],
    ['a by-hand flag that is not a boolean', { ...row, summary_by_hand: 'yes' }],
  ])('refuses %s', (_name, value) => {
    expect(() => sessionOf(value)).toThrow('mismatch');
  });
});

const made = (
  number: number,
  endedAt: string | null,
  over: Partial<GameSession> = {},
): GameSession => ({
  id: `s${number}`,
  number,
  startedAt: 'x',
  endedAt,
  summary: null,
  summaryState: endedAt === null ? 'none' : 'pending',
  summaryReason: null,
  summaryByHand: false,
  ...over,
});

describe('lastClosed', () => {
  test('is the closed session with the highest number, wherever it is', () => {
    const one = made(1, 'y');
    const two = made(2, 'y');
    expect(lastClosed([one, two])).toBe(two);
    expect(lastClosed([two, one])).toBe(two);
  });

  test('is not the one that is open, even if it is the highest', () => {
    const one = made(1, 'y');
    expect(lastClosed([one, made(2, null)])).toBe(one);
    expect(lastClosed([made(2, null), one])).toBe(one);
  });

  test('is none with no sessions or none closed', () => {
    expect(lastClosed([])).toBeNull();
    expect(lastClosed([made(1, null)])).toBeNull();
  });
});

describe('openSession', () => {
  const closed = made(1, 'y');
  const open = made(2, null);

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
  expect(SESSION_COLUMNS).toBe(
    'id, number, started_at, ended_at, summary, summary_state, summary_error, summary_by_hand',
  );
  expect(SESSION_COLUMNS).not.toContain('summary_gm');
  expect(SESSION_COLUMNS).not.toContain('*');
});

test('a summary has the length the table allows', () => {
  expect(SUMMARY_MAX_LENGTH).toBe(8000);
});

describe('summaryNotice', () => {
  const notice = (over: Partial<GameSession>, working = false) =>
    summaryNotice(made(3, 'y', over), working);

  test('says nothing of a session that has none', () => {
    expect(notice({ summaryState: 'none' })).toBeNull();
  });

  test('says it is being written while this page waits for it, with nothing to do', () => {
    expect(notice({ summaryState: 'pending' }, true)).toStrictEqual({
      text: 'Escribiendo el resumen de la sesión 3…',
      actions: [],
    });
  });

  test('says it is not written when nobody is on it, and offers to ask for it or to write it', () => {
    expect(notice({ summaryState: 'pending' })).toStrictEqual({
      text: 'El resumen de la sesión 3 aún no está escrito.',
      actions: ['ask', 'write'],
    });
  });

  test.each([
    ['out_of_budget', 'Se ha gastado lo previsto para la IA.'],
    ['unavailable', 'La IA no ha respondido.'],
    ['timeout', 'La IA ha tardado demasiado.'],
    ['invalid_reply', 'La IA no ha devuelto un resumen que se pueda usar.'],
    ['not_configured', 'La IA no está disponible aquí.'],
  ] as const)('says why it failed (%s), and offers to try again or to write it', (reason, why) => {
    expect(notice({ summaryState: 'failed', summaryReason: reason })).toStrictEqual({
      text: `No se ha podido escribir el resumen de la sesión 3. ${why}`,
      actions: ['retry', 'write'],
    });
  });

  test('a session too long to summarise is only offered to be written', () => {
    expect(notice({ summaryState: 'failed', summaryReason: 'too_long' })).toStrictEqual({
      text: 'No se ha podido escribir el resumen de la sesión 3. La sesión es demasiado larga para resumirla con la IA.',
      actions: ['write'],
    });
  });

  test('a failure with no reason is still a failure', () => {
    expect(notice({ summaryState: 'failed' })).toStrictEqual({
      text: 'No se ha podido escribir el resumen de la sesión 3.',
      actions: ['retry', 'write'],
    });
  });

  test('says that a session in which nothing was said has nothing to summarise', () => {
    expect(notice({ summaryState: 'empty' })).toStrictEqual({
      text: 'En la sesión 3 no se dijo nada, así que no hay nada que resumir.',
      actions: ['write'],
    });
  });

  test('offers to read and correct what is written, and says when a person wrote it', () => {
    expect(notice({ summaryState: 'ready' })).toStrictEqual({
      text: 'Resumen de la sesión 3.',
      actions: ['read'],
    });
    expect(notice({ summaryState: 'ready', summaryByHand: true })).toStrictEqual({
      text: 'Resumen de la sesión 3, escrito a mano.',
      actions: ['read'],
    });
  });
});

test.each([
  ['forbidden', 'Solo quien dirige la mesa puede hacer esto con las sesiones.'],
  ['not_ready', 'Las sesiones aún no están disponibles en este servidor.'],
  ['not_found', 'No encontramos esa sesión.'],
  ['invalid', 'Escribe algún texto, de 8000 caracteres como mucho.'],
  ['unavailable', 'El servidor no responde ahora mismo. Vuelve a intentarlo dentro de un rato.'],
  ['bridge_down', 'El puente de IA local no responde.'],
  ['network', /cuervos mensajeros/],
  ['unknown', /algo ha fallado/],
] as const)('says %s in plain words', (error, message) => {
  if (typeof message === 'string') expect(sessionErrorMessage(error)).toBe(message);
  else expect(sessionErrorMessage(error)).toMatch(message);
});
