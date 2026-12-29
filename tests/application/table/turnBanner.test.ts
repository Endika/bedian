import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import {
  aiThinking,
  turnBanner,
  UNAVAILABLE_TEXT,
} from '../../../src/application/table/turnBanner';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { turnState } from '../../fakes/fakeTurn';

const seats: Pick<Seat, 'id' | 'characters'>[] = [
  { id: 's1', characters: [{ id: 'c1', name: 'Ada', principal: true }] },
  { id: 's2', characters: [] },
];
const gm = { isGm: true };
const player = { isGm: false };
const ai = (changes = {}) => turnState({ phase: 'gm', gmStep: 'ai', ...changes });

test('the table waits, and says for whom, only while the AI that runs it answers', () => {
  expect(aiThinking(ai(), true)).toStrictEqual({ text: 'El máster está pensando…', step: null });
  const progress = { doing: 'moving', step: 2, maxSteps: 6 } as const;
  expect(aiThinking(ai({ progress }), true)).toStrictEqual({
    text: 'El máster está moviendo las fichas…',
    step: 'paso 2 de 6',
  });
  expect(aiThinking(turnState({ phase: 'companions', progress }), true)).toStrictEqual({
    text: 'Los compañeros están pensando su turno…',
    step: null,
  });
  expect(aiThinking(ai(), false)).toBeNull();
  expect(aiThinking(turnState(), true)).toBeNull();
  expect(aiThinking(turnState({ phase: 'gm', gmStep: 'person' }), true)).toBeNull();
});

describe('the players', () => {
  test('are asked what they do', () => {
    expect(turnBanner(turnState(), player, seats, true)).toStrictEqual({
      text: 'Os toca: ¿qué hacéis?',
      detail: null,
      action: null,
    });
  });

  test('are not asked for anything once the session is closed', () => {
    expect(turnBanner(turnState(), player, seats, true, null, true)).toStrictEqual({
      text: 'La sesión está cerrada. Para seguir jugando, escribid en el chat.',
      detail: null,
      action: null,
    });
  });

  test('are told that a board is what the game master lacks', () => {
    expect(turnBanner(turnState({ lastError: 'no_board' }), player, seats, true)).toStrictEqual({
      text: 'El máster no puede seguir sin un tablero. Quien dirige tiene que llevar al grupo a uno.',
      detail: null,
      action: 'retry',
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
  test.each([['the players', turnState()]])('says so instead of %s', (_name, state) => {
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

describe('in a combat', () => {
  const view = (...entries: Parameters<typeof combatView>[0]) => combatView(entries, { round: 2 });
  const aria = entry({ position: 1, current: true, mine: true, label: 'Aria' });
  const goblins = entry({
    position: 2,
    current: true,
    label: 'Goblin',
    count: 3,
    side: 'foe',
    controller: 'gm',
  });
  const unseen = entry({
    position: 3,
    current: true,
    label: null,
    side: null,
    count: 0,
    controller: null,
  });
  const other = entry({ position: 4, label: 'Ada' });
  const ada = { ...other, current: true };

  test('tells the person whose turn it is that it is theirs, with a button to end it', () => {
    expect(turnBanner(turnState(), player, seats, true, view(other, aria))).toStrictEqual({
      text: 'Asalto 2 · Te toca, Aria',
      detail: null,
      action: 'end-turn',
    });
  });

  test('tells everyone else whose turn it is, with no button, as far as they see it', () => {
    expect(turnBanner(turnState(), player, seats, true, view(goblins))).toStrictEqual({
      text: 'Asalto 2 · Turno de Goblin (3)',
      detail: null,
      action: null,
    });
    expect(turnBanner(turnState(), player, seats, true, view(unseen)).text).toBe(
      'Asalto 2 · Turno de Desconocido',
    );
  });

  test('is the ordinary banner while nobody has the turn, or there is no combat', () => {
    expect(turnBanner(turnState(), player, seats, true, view(other)).text).toBe(
      'Os toca: ¿qué hacéis?',
    );
    expect(turnBanner(turnState(), player, seats, true, null).text).toBe('Os toca: ¿qué hacéis?');
  });

  test('says who the master thinks the turn of, and keeps the attempts', () => {
    expect(turnBanner(ai({ attempts: 1 }), player, seats, true, view(goblins))).toStrictEqual({
      text: 'Asalto 2 · El máster está pensando el turno de Goblin (3)',
      detail: 'Reintentando (2 de 3)…',
      action: null,
    });
  });

  test('does not name a creature the viewer does not see', () => {
    expect(turnBanner(ai(), player, seats, true, view(unseen)).text).toBe(
      'Asalto 2 · El máster está pensando…',
    );
  });

  test('names the companion who acts, with the round', () => {
    const state = turnState({ phase: 'companions', actingSeatId: 's1', openedBy: 'other' });
    expect(turnBanner(state, player, seats, true, view(ada)).text).toBe(
      'Asalto 2 · Ada está pensando su turno…',
    );
    expect(
      turnBanner(turnState({ phase: 'companions', openedBy: 'o' }), player, seats, true, view(ada))
        .text,
    ).toBe('Asalto 2 · Los compañeros están pensando su turno…');
  });

  test('puts the round before what the game master does in person', () => {
    const person = ai({ gmStep: 'person' });
    const brun = entry({ current: true, label: 'Brun' });
    expect(turnBanner(person, gm, seats, true, view(brun))).toStrictEqual({
      text: 'Asalto 2 · Te toca responder',
      detail: null,
      action: 'end-answer',
    });
    expect(turnBanner(person, player, seats, true, view(goblins)).text).toBe(
      'Asalto 2 · El máster juega el turno de Goblin (3)',
    );
    const unseen = view(entry({ current: true, label: null }));
    expect(turnBanner(person, player, seats, true, unseen).text).toBe(
      'Asalto 2 · El máster está respondiendo…',
    );
    expect(turnBanner(person, player, seats, true).text).toBe('El máster está respondiendo…');
    const review = ai({ gmStep: 'review' });
    expect(turnBanner(review, gm, seats, true, view(goblins)).text).toBe(
      'Asalto 2 · Revisa la propuesta del copiloto',
    );
    expect(turnBanner(review, player, seats, true, view(goblins)).text).toBe(
      'Asalto 2 · El máster está pensando…',
    );
  });

  test('lets the game master end the turns they play in person, seen or not by the group', () => {
    const person = ai({ gmStep: 'person' });
    expect(turnBanner(person, gm, seats, true, view(goblins))).toStrictEqual({
      text: 'Asalto 2 · Turno de Goblin (3)',
      detail: null,
      action: 'end-turn',
    });
    expect(turnBanner(person, gm, seats, true, view(unseen)).action).toBe('end-turn');
  });

  test('never takes the end of a turn away because the AI failed or is not there', () => {
    expect(
      turnBanner(turnState({ lastError: 'timeout' }), player, seats, true, view(aria)),
    ).toStrictEqual({
      text: 'Asalto 2 · Te toca, Aria',
      detail: 'El máster no ha podido responder: escríbelo otra vez si hace falta.',
      action: 'end-turn',
    });
    expect(turnBanner(turnState(), player, seats, false, view(aria))).toStrictEqual({
      text: 'Asalto 2 · Te toca, Aria',
      detail: null,
      action: 'end-turn',
    });
  });

  test('lets the game master pass the turn of an AI that is not there, and tells the others so', () => {
    const passed = {
      text: 'Asalto 2 · Turno de Goblin (3)',
      detail: UNAVAILABLE_TEXT,
      action: 'end-turn',
    };
    expect(turnBanner(ai(), gm, seats, false, view(goblins))).toStrictEqual(passed);
    expect(
      turnBanner(ai({ lastError: 'not_configured' }), gm, seats, true, view(goblins)),
    ).toStrictEqual(passed);
    expect(turnBanner(turnState({ phase: 'companions' }), gm, seats, false, view(ada)).action).toBe(
      'end-turn',
    );
    expect(turnBanner(ai(), player, seats, false, view(goblins)).text).toBe(UNAVAILABLE_TEXT);
    expect(turnBanner(ai(), gm, seats, true, view(goblins)).action).toBeNull();
  });
});
