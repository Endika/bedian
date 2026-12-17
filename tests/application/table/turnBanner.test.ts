import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import { turnBanner, UNAVAILABLE_TEXT } from '../../../src/application/table/turnBanner';
import { turnState } from '../../fakes/fakeTurn';

const seats: Pick<Seat, 'id' | 'characters'>[] = [
  { id: 's1', characters: [{ id: 'c1', name: 'Ada', principal: true }] },
  { id: 's2', characters: [] },
];
const gm = { isGm: true };
const player = { isGm: false };
const ai = (changes = {}) => turnState({ phase: 'gm', gmStep: 'ai', ...changes });

describe('the players', () => {
  test('are asked what they do', () => {
    expect(turnBanner(turnState(), player, seats, true)).toStrictEqual({
      text: 'Os toca: ¿qué hacéis?',
      detail: null,
      action: null,
    });
  });

  test('are told the game master could not answer, with a button to try again', () => {
    for (const viewer of [gm, player]) {
      expect(turnBanner(turnState({ lastError: 'timeout' }), viewer, seats, true)).toStrictEqual({
        text: 'El máster no ha podido responder. Vuestras acciones siguen guardadas.',
        detail: null,
        action: 'retry',
      });
    }
  });

  test('are told there is no AI here when the server says no model is wired, with no button', () => {
    expect(turnBanner(turnState({ lastError: 'not_configured' }), gm, seats, true)).toStrictEqual({
      text: UNAVAILABLE_TEXT,
      detail: null,
      action: null,
    });
    expect(UNAVAILABLE_TEXT).toBe('La IA no está disponible aquí');
  });
});

describe('the AI as game master', () => {
  test('is thinking, for everyone', () => {
    for (const viewer of [gm, player]) {
      expect(turnBanner(ai(), viewer, seats, true)).toStrictEqual({
        text: 'El máster está pensando…',
        detail: null,
        action: null,
      });
    }
  });

  test('says which attempt it is on after a failure', () => {
    expect(turnBanner(ai({ attempts: 1 }), player, seats, true).detail).toBe(
      'Reintentando (2 de 3)…',
    );
    expect(turnBanner(ai({ attempts: 2 }), player, seats, true).detail).toBe(
      'Reintentando (3 de 3)…',
    );
  });
});

describe('the game master', () => {
  test('reviews the proposal of the copilot, and the players wait for them', () => {
    const review = turnState({ phase: 'gm', gmStep: 'review' });
    expect(turnBanner(review, gm, seats, true)).toStrictEqual({
      text: 'Revisa la propuesta del copiloto',
      detail: null,
      action: null,
    });
    expect(turnBanner(review, player, seats, true).text).toBe('El máster está pensando…');
  });

  test('is asked to answer, with the button to say they are done, and the players are told they do', () => {
    const person = turnState({ phase: 'gm', gmStep: 'person' });
    expect(turnBanner(person, gm, seats, true)).toStrictEqual({
      text: 'Te toca responder',
      detail: null,
      action: 'end-answer',
    });
    expect(turnBanner(person, player, seats, true)).toStrictEqual({
      text: 'El máster está respondiendo…',
      detail: null,
      action: null,
    });
  });
});

describe('the companions', () => {
  test('name the one who acts', () => {
    const state = turnState({ phase: 'companions', actingSeatId: 's1' });
    expect(turnBanner(state, player, seats, true)).toStrictEqual({
      text: 'Ada está pensando su turno…',
      detail: null,
      action: null,
    });
  });

  test('are all named when none is acting yet, or the one acting has no character', () => {
    for (const actingSeatId of [null, 's2', 'missing']) {
      expect(
        turnBanner(turnState({ phase: 'companions', actingSeatId }), gm, seats, true).text,
      ).toBe('Los compañeros están pensando su turno…');
    }
  });
});

describe('with no AI available', () => {
  test.each([
    ['the players', turnState()],
    ['the AI as game master', ai()],
    ['the companions', turnState({ phase: 'companions' })],
  ])('says so instead of %s', (_name, state) => {
    expect(turnBanner(state, gm, seats, false)).toStrictEqual({
      text: UNAVAILABLE_TEXT,
      detail: null,
      action: null,
    });
  });

  test('still tells the game master to review or answer', () => {
    expect(turnBanner(turnState({ phase: 'gm', gmStep: 'review' }), gm, seats, false).text).toBe(
      'Revisa la propuesta del copiloto',
    );
    expect(turnBanner(turnState({ phase: 'gm', gmStep: 'person' }), gm, seats, false).action).toBe(
      'end-answer',
    );
  });
});
