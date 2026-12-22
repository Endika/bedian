import { describe, expect, test, vi } from 'vitest';
import type {
  BoardFailure,
  BoardGateway,
  FogRequest,
} from '../../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../../src/application/board/boardMessages';
import { placeRequest } from '../../../../src/application/board/table/pieces';
import {
  refusalOf,
  sendAmbient,
  sendChange,
  sendDoor,
  sendEdges,
  sendFog,
  sendMove,
  sendPlace,
  sendReveal,
  sendRoute,
  sendUndo,
} from '../../../../src/application/board/table/tableActions';
import { REVEAL_UNSUPPORTED_MESSAGE } from '../../../../src/application/board/table/tableMessages';
import { MAX_FOG_CELLS } from '../../../../src/domain/board/fog/brush';
import { boardToken } from '../../../server/board/boardFixtures';

const edge = { axis: 'horizontal', index: 5 } as const;

function gateway(parts: Partial<BoardGateway>): BoardGateway {
  return parts as BoardGateway;
}

describe('sending a move', () => {
  test('sends the board, the token, the path and the version on screen', async () => {
    const move = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, cost: 15, tokens: [] },
    }));
    const path = [{ x: 1, y: 0 }];
    const outcome = await sendMove(gateway({ move }), 'b1', 4, 't1', path, null, 'ft');
    expect(move).toHaveBeenCalledWith({ boardId: 'b1', tokenId: 't1', path, version: 4 });
    expect(outcome).toStrictEqual({ message: 'Te mueves 15 pies.', reload: true, version: 10 });
  });

  test('asks for a free move only when told to, and says the token was put there, not walked', async () => {
    const move = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, cost: 0, tokens: [] },
    }));
    const path = [{ x: 6, y: 1 }];
    const own = await sendMove(gateway({ move }), 'b1', 4, 't1', path, null, 'ft', true);
    expect(move).toHaveBeenLastCalledWith({
      boardId: 'b1',
      tokenId: 't1',
      path,
      version: 4,
      free: true,
    });
    expect(own).toStrictEqual({ message: 'Te has colocado.', reload: true, version: 10 });
    const other = await sendMove(gateway({ move }), 'b1', 4, 't1', path, 'Remedios', 'ft', true);
    expect(other.message).toBe('Has colocado a Remedios.');
    await sendMove(gateway({ move }), 'b1', 4, 't1', path, null, 'ft', false);
    expect(move).toHaveBeenLastCalledWith({ boardId: 'b1', tokenId: 't1', path, version: 4 });
  });

  test("names the token when it is not the person's own", async () => {
    const move = async () => ({ ok: true as const, value: { version: 10, cost: 10, tokens: [] } });
    const outcome = await sendMove(gateway({ move }), 'b1', 4, 't1', [], 'Remedios', 'm');
    expect(outcome.message).toBe('Remedios se mueve 3 m.');
  });

  test('asks to set the border colour the entry says, or none', async () => {
    const setBorder = vi.fn(async () => ({ ok: true as const, value: { version: 8, tokens: [] } }));
    const outcome = await sendChange(gateway({ setBorder }), 'b1', 7, 't1', {
      kind: 'border',
      color: '#12ab9f',
      done: 'Hecho.',
    });
    expect(setBorder).toHaveBeenCalledWith({
      boardId: 'b1',
      version: 7,
      tokenId: 't1',
      color: '#12ab9f',
    });
    expect(outcome).toStrictEqual({ message: 'Hecho.', reload: true, version: 8 });
    await sendChange(gateway({ setBorder }), 'b1', 7, 't1', {
      kind: 'border',
      color: null,
      done: 'Hecho.',
    });
    expect(setBorder).toHaveBeenLastCalledWith({
      boardId: 'b1',
      version: 7,
      tokenId: 't1',
      color: null,
    });
  });

  test('asks to set the difficulty to notice the entry says, a number, the one of the Stealth or none', async () => {
    const setNoticeDc = vi.fn(async () => ({
      ok: true as const,
      value: { version: 8, tokens: [] },
    }));
    const outcome = await sendChange(gateway({ setNoticeDc }), 'b1', 7, 't1', {
      kind: 'noticeDc',
      dc: 15,
      done: 'Hecho.',
    });
    expect(setNoticeDc).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1', dc: 15 });
    expect(outcome).toStrictEqual({ message: 'Hecho.', reload: true, version: 8 });
    for (const dc of ['stealth', null] as const) {
      await sendChange(gateway({ setNoticeDc }), 'b1', 7, 't1', {
        kind: 'noticeDc',
        dc,
        done: 'Hecho.',
      });
      expect(setNoticeDc).toHaveBeenLastCalledWith({
        boardId: 'b1',
        version: 7,
        tokenId: 't1',
        dc,
      });
    }
  });

  test('a refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'move_refused', reason: 'occupied', step: 1 };
    const outcome = await sendMove(
      gateway({ move: async () => failure }),
      'b1',
      9,
      't1',
      [],
      null,
      'm',
    );
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test.each(['stale_version', 'token_not_found'] as const)(
    '%s asks for the board again',
    async (error) => {
      const failure: BoardFailure = { ok: false, error };
      const outcome = await sendMove(
        gateway({ move: async () => failure }),
        'b1',
        9,
        't1',
        [],
        null,
        'm',
      );
      expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: true });
    },
  );

  test.each(['network', 'move_blocked', 'not_your_token'] as const)(
    '%s does not',
    async (error) => {
      const failure: BoardFailure = { ok: false, error };
      const outcome = await sendMove(
        gateway({ move: async () => failure }),
        'b1',
        9,
        't1',
        [],
        null,
        'm',
      );
      expect(outcome.reload).toBe(false);
    },
  );
});

describe('setting the townsfolk walking', () => {
  test('asks for the version the screen shows and tells the board to be loaded again', async () => {
    const ambient = vi.fn(async () => ({ ok: true as const, value: { version: 9 } }));
    const outcome = await sendAmbient(gateway({ ambient }), 'b1', 8);
    expect(ambient).toHaveBeenCalledWith({ boardId: 'b1', version: 8 });
    expect(outcome).toStrictEqual({
      message: 'El ambiente se ha puesto en marcha: cada cual ha dado sus pasos.',
      reload: true,
      version: 9,
    });
  });

  test.each([
    ['stale_version', true],
    ['in_combat', false],
    ['board_not_found', false],
  ] as const)('a refusal %s says why, and loads the board again: %s', async (error, reload) => {
    const failure: BoardFailure = { ok: false, error };
    const outcome = await sendAmbient(gateway({ ambient: async () => failure }), 'b1', 8);
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload });
  });
});

describe('sending the route of a patrol', () => {
  const route = [
    { x: 1, y: 2 },
    { x: 3, y: 2 },
  ];

  test('sets the route, says so, and has nothing to load again', async () => {
    const setRoute = vi.fn(async () => ({ ok: true as const, value: { route } }));
    const outcome = await sendRoute(gateway({ setRoute }), 'b1', 't1', route);
    expect(setRoute).toHaveBeenCalledWith({ boardId: 'b1', tokenId: 't1', route });
    expect(outcome).toStrictEqual({
      message: 'Ruta guardada: la patrulla la seguirá al ritmo de la mesa.',
      reload: false,
      done: true,
    });
  });

  test('an empty route takes it away, and says so', async () => {
    const setRoute = vi.fn(async () => ({ ok: true as const, value: { route: [] } }));
    const outcome = await sendRoute(gateway({ setRoute }), 'b1', 't1', []);
    expect(setRoute).toHaveBeenCalledWith({ boardId: 'b1', tokenId: 't1', route: null });
    expect(outcome).toStrictEqual({
      message: 'Ruta borrada: la patrulla se queda donde está.',
      reload: false,
      done: true,
    });
  });

  test.each([
    ['token_not_found', true],
    ['cell_blocked', false],
    ['out_of_bounds', false],
  ] as const)('a refusal %s says why, and loads the board again: %s', async (error, reload) => {
    const failure: BoardFailure = { ok: false, error };
    const outcome = await sendRoute(gateway({ setRoute: async () => failure }), 'b1', 't1', route);
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload });
  });
});

describe('sending a door', () => {
  test('an open door is asked to close, and the answer names the state', async () => {
    const door = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, edge, state: 'closed' as const },
    }));
    const outcome = await sendDoor(gateway({ door }), 'b1', { edge, state: 'open' });
    expect(door).toHaveBeenCalledWith({ boardId: 'b1', edge, action: 'close' });
    expect(outcome).toStrictEqual({ message: 'Puerta cerrada.', reload: true, version: 10 });
  });

  test('a closed door is asked to open', async () => {
    const door = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, edge, state: 'open' as const },
    }));
    const outcome = await sendDoor(gateway({ door }), 'b1', { edge, state: 'closed' });
    expect(door).toHaveBeenCalledWith({ boardId: 'b1', edge, action: 'open' });
    expect(outcome.message).toBe('Puerta abierta.');
  });

  test('a locked door says so', async () => {
    const failure: BoardFailure = { ok: false, error: 'door_locked' };
    const outcome = await sendDoor(gateway({ door: async () => failure }), 'b1', {
      edge,
      state: 'locked',
    });
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test('an old board asks for the board again', async () => {
    const failure: BoardFailure = { ok: false, error: 'stale_version' };
    const outcome = await sendDoor(gateway({ door: async () => failure }), 'b1', {
      edge,
      state: 'open',
    });
    expect(outcome.reload).toBe(true);
  });
});

describe('the words for a drop that goes nowhere', () => {
  test('no route and too far say so', () => {
    expect(refusalOf({ kind: 'blocked' })).toBe('No hay camino hasta ahí.');
    expect(refusalOf({ kind: 'far', path: [], cost: 40 })).toBe(
      'Se te acaba el aliento antes de llegar: no te alcanza el movimiento para ir tan lejos.',
    );
  });
});

describe('the words for a drop in the turn of a combat', () => {
  test('a creature that is prone is told to stand up', () => {
    expect(refusalOf({ kind: 'prone' })).toBe(
      'Derribado: hay que levantarse antes de echar a andar.',
    );
  });

  test('a route that is far says what is left of the turn, in the unit of the table', () => {
    const far = { kind: 'far' as const, path: [], cost: 40, left: 9 };
    expect(refusalOf(far, 'm')).toBe('Queda lejos: te quedan 2,7 m de movimiento en este turno.');
    expect(refusalOf(far, 'ft')).toBe('Queda lejos: te quedan 9 pies de movimiento en este turno.');
  });

  test('a route that is far in feet by default', () => {
    expect(refusalOf({ kind: 'far', path: [], cost: 40, left: 9 })).toBe(
      'Queda lejos: te quedan 2,7 m de movimiento en este turno.',
    );
  });
});

describe('placing a piece', () => {
  const orc = () =>
    ({ label: 'Orco', side: 'foe', category: 'medium', ownerId: null, characterId: null }) as const;

  test('sends the board, the version on screen and the cell, and says the piece came in', async () => {
    const place = vi.fn(async () => ({
      ok: true as const,
      value: { version: 8, tokenId: 't9', tokens: [] },
    }));
    const outcome = await sendPlace(gateway({ place }), 'b1', 7, orc(), { x: 2, y: 3 });
    expect(place).toHaveBeenCalledWith(placeRequest('b1', 7, orc(), { x: 2, y: 3 }));
    expect(outcome).toStrictEqual({
      message: 'La ficha «Orco» entra en el tablero.',
      reload: true,
      version: 8,
    });
  });

  test('a refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'cell_occupied' };
    const outcome = await sendPlace(gateway({ place: async () => failure }), 'b1', 7, orc(), {
      x: 0,
      y: 0,
    });
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test('a board that moved on asks for the board again', async () => {
    const failure: BoardFailure = { ok: false, error: 'stale_version' };
    const outcome = await sendPlace(gateway({ place: async () => failure }), 'b1', 7, orc(), {
      x: 0,
      y: 0,
    });
    expect(outcome.reload).toBe(true);
  });
});

describe('changing a token', () => {
  const patch = () => ({ kind: 'patch', patch: { hidden: true }, done: 'Oculta.' }) as const;

  test('asks to patch with the changes and says what the entry says', async () => {
    const patchCall = vi.fn(async () => ({ ok: true as const, value: { version: 8, tokens: [] } }));
    const outcome = await sendChange(gateway({ patch: patchCall }), 'b1', 7, 't1', patch());
    expect(patchCall).toHaveBeenCalledWith({
      boardId: 'b1',
      version: 7,
      tokenId: 't1',
      hidden: true,
    });
    expect(outcome).toStrictEqual({ message: 'Oculta.', reload: true, version: 8 });
  });

  test('asks to remove for a removal', async () => {
    const remove = vi.fn(async () => ({ ok: true as const, value: { version: 8, tokens: [] } }));
    const outcome = await sendChange(gateway({ remove }), 'b1', 7, 't1', {
      kind: 'remove',
      done: 'Fuera.',
    });
    expect(remove).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1' });
    expect(outcome).toStrictEqual({ message: 'Fuera.', reload: true, version: 8 });
  });

  test('asks for the copies of a token, as many as the entry says', async () => {
    const copy = vi.fn(async () => ({
      ok: true as const,
      value: { version: 8, tokenIds: ['c1'], tokens: [] },
    }));
    const outcome = await sendChange(gateway({ copy }), 'b1', 7, 't1', {
      kind: 'copy',
      count: 3,
      done: 'Tres.',
    });
    expect(copy).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1', count: 3 });
    expect(outcome).toStrictEqual({ message: 'Tres.', reload: true, version: 8 });
  });

  test('asks to take the copies away for that entry', async () => {
    const removeCopies = vi.fn(async () => ({
      ok: true as const,
      value: { version: 8, tokens: [] },
    }));
    const outcome = await sendChange(gateway({ removeCopies }), 'b1', 7, 't1', {
      kind: 'removeCopies',
      done: 'Fuera.',
    });
    expect(removeCopies).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1' });
    expect(outcome.reload).toBe(true);
  });

  test('asks to disguise with the name, the side and the portrait, and to reveal', async () => {
    const answer = async () => ({ ok: true as const, value: { version: 8, tokens: [] } });
    const disguise = vi.fn(answer);
    const reveal = vi.fn(answer);
    await sendChange(gateway({ disguise }), 'b1', 7, 't1', {
      kind: 'disguise',
      label: 'La posadera',
      side: 'neutral',
      portrait: 'gente-tabernera',
      done: 'Hecho.',
    });
    expect(disguise).toHaveBeenCalledWith({
      boardId: 'b1',
      version: 7,
      tokenId: 't1',
      label: 'La posadera',
      side: 'neutral',
      portrait: 'gente-tabernera',
    });
    await sendChange(gateway({ reveal }), 'b1', 7, 't1', { kind: 'reveal', done: 'Revelada.' });
    expect(reveal).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1' });
  });

  test('asks to set the bars with the three places the entry says', async () => {
    const setBars = vi.fn(async () => ({ ok: true as const, value: { version: 8, tokens: [] } }));
    const bars = [{ name: 'Ki', current: 1, max: 2, extra: 0, shown: false }, null, null];
    const outcome = await sendChange(gateway({ setBars }), 'b1', 7, 't1', {
      kind: 'bars',
      bars,
      done: 'Hecho.',
    });
    expect(setBars).toHaveBeenCalledWith({ boardId: 'b1', version: 7, tokenId: 't1', bars });
    expect(outcome).toStrictEqual({ message: 'Hecho.', reload: true, version: 8 });
  });

  test('a refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'owner_not_player' };
    const outcome = await sendChange(
      gateway({ patch: async () => failure }),
      'b1',
      7,
      't1',
      patch(),
    );
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test.each(['stale_version', 'token_not_found'] as const)(
    '%s asks for the board again',
    async (error) => {
      const outcome = await sendChange(
        gateway({ remove: async () => ({ ok: false, error }) }),
        'b1',
        7,
        't1',
        { kind: 'remove', done: 'Fuera.' },
      );
      expect(outcome.reload).toBe(true);
    },
  );
});

describe('sending a move back', () => {
  const plan = () => ({
    ok: true as const,
    token: boardToken({ id: 't1', label: 'Orco' }),
    path: [{ x: 1, y: 0 }],
    version: 8,
  });

  test('walks the path against the version of the plan and says the move is undone', async () => {
    const move = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, cost: 5, tokens: [] },
    }));
    const outcome = await sendUndo(gateway({ move }), 'b1', plan());
    expect(move).toHaveBeenCalledWith({
      boardId: 'b1',
      tokenId: 't1',
      path: plan().path,
      version: 8,
    });
    expect(outcome).toStrictEqual({
      message: 'Movimiento deshecho: Orco vuelve a su casilla.',
      reload: true,
      version: 10,
    });
  });

  test('says why the server refused, as when the board changed meanwhile', async () => {
    const failure: BoardFailure = { ok: false, error: 'stale_version' };
    const outcome = await sendUndo(gateway({ move: async () => failure }), 'b1', plan());
    expect(outcome).toStrictEqual({
      message: 'Ya no se puede deshacer: la mesa ha cambiado.',
      reload: true,
    });
  });

  test('says why for any other refusal', async () => {
    const failure: BoardFailure = { ok: false, error: 'move_blocked' };
    const outcome = await sendUndo(gateway({ move: async () => failure }), 'b1', plan());
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test('a token that is gone asks for the board again', async () => {
    const failure: BoardFailure = { ok: false, error: 'token_not_found' };
    const outcome = await sendUndo(gateway({ move: async () => failure }), 'b1', plan());
    expect(outcome.reload).toBe(true);
  });
});

describe('finding a secret door', () => {
  const answer = (state: 'open' | 'closed' | 'locked') =>
    vi.fn(async () => ({ ok: true as const, value: { version: 10, edge, state } }));

  test('asks to reveal, and says it was found', async () => {
    const door = answer('closed');
    const outcome = await sendReveal(gateway({ door }), 'b1', edge, false);
    expect(door).toHaveBeenCalledWith({ boardId: 'b1', edge, action: 'reveal' });
    expect(outcome).toStrictEqual({
      message: 'Has descubierto la puerta secreta.',
      reload: true,
      version: 10,
    });
  });

  test('asks to reveal and open, and says both were done', async () => {
    const door = answer('open');
    const outcome = await sendReveal(gateway({ door }), 'b1', edge, true);
    expect(door).toHaveBeenCalledWith({ boardId: 'b1', edge, action: 'reveal_open' });
    expect(outcome.message).toBe('Has descubierto y abierto la puerta secreta.');
  });

  test('a locked one is found and said to stay locked', async () => {
    const outcome = await sendReveal(gateway({ door: answer('locked') }), 'b1', edge, true);
    expect(outcome.message).toContain('sigue cerrada');
  });

  test('a function that does not know the action is told apart from any other refusal', async () => {
    const failure: BoardFailure = { ok: false, error: 'invalid_request' };
    const outcome = await sendReveal(gateway({ door: async () => failure }), 'b1', edge, false);
    expect(outcome).toStrictEqual({ message: REVEAL_UNSUPPORTED_MESSAGE, reload: false });
  });

  test.each([
    ['forbidden', false],
    ['not_a_secret_door', true],
    ['stale_version', true],
    ['network', false],
  ] as const)('a refusal %s says why (reload: %s)', async (error, reload) => {
    const failure: BoardFailure = { ok: false, error };
    const outcome = await sendReveal(gateway({ door: async () => failure }), 'b1', edge, true);
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload });
  });
});

describe('sending a fog stroke', () => {
  const cells = (count: number) => Array.from({ length: count }, (_, x) => ({ x, y: 0 }));

  test('sends the cells and the mode against the version on screen, and says how many were done', async () => {
    const fog = vi.fn(async () => ({ ok: true as const, value: { version: 9 } }));
    const outcome = await sendFog(gateway({ fog }), 'b1', 8, cells(2), 'cover');
    expect(fog).toHaveBeenCalledWith({ boardId: 'b1', version: 8, cells: cells(2), mode: 'cover' });
    expect(outcome).toStrictEqual({
      message: 'Tapadas 2 casillas para el grupo.',
      reload: true,
      version: 9,
    });
  });

  test('says it in the singular and for a reveal', async () => {
    const fog = async () => ({ ok: true as const, value: { version: 9 } });
    expect((await sendFog(gateway({ fog }), 'b1', 8, cells(1), 'cover')).message).toBe(
      'Tapada 1 casilla para el grupo.',
    );
    expect((await sendFog(gateway({ fog }), 'b1', 8, cells(1), 'reveal')).message).toBe(
      'Revelada 1 casilla al grupo.',
    );
  });

  test('a stroke too big for one request goes in several, each against the version the last gave', async () => {
    let version = 8;
    const fog = vi.fn(async (_request: FogRequest) => ({
      ok: true as const,
      value: { version: ++version },
    }));
    const outcome = await sendFog(gateway({ fog }), 'b1', 8, cells(MAX_FOG_CELLS + 5), 'reveal');
    expect(
      fog.mock.calls.map(([request]) => [request.version, request.cells.length]),
    ).toStrictEqual([
      [8, MAX_FOG_CELLS],
      [9, 5],
    ]);
    expect(outcome).toStrictEqual({
      message: `Reveladas ${MAX_FOG_CELLS + 5} casillas al grupo.`,
      reload: true,
      version: 10,
    });
  });

  test('a refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'forbidden' };
    const outcome = await sendFog(
      gateway({ fog: async () => failure }),
      'b1',
      8,
      cells(1),
      'cover',
    );
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: false });
  });

  test('a stale version asks for the board again', async () => {
    const failure: BoardFailure = { ok: false, error: 'stale_version' };
    const outcome = await sendFog(
      gateway({ fog: async () => failure }),
      'b1',
      8,
      cells(1),
      'cover',
    );
    expect(outcome).toStrictEqual({ message: boardFailureMessage(failure), reload: true });
  });

  test('an invalid request is not taken for an old function', async () => {
    const failure: BoardFailure = { ok: false, error: 'invalid_request' };
    const outcome = await sendFog(
      gateway({ fog: async () => failure }),
      'b1',
      8,
      cells(1),
      'cover',
    );
    expect(outcome.message).toBe(boardFailureMessage(failure));
  });

  test.each(['not_found'] as const)(
    'a function that answers %s does not know the brush yet, and says so',
    async (error) => {
      const outcome = await sendFog(
        gateway({ fog: async () => ({ ok: false, error }) }),
        'b1',
        8,
        cells(1),
        'cover',
      );
      expect(outcome).toStrictEqual({
        message: 'La mesa aún no sabe pintar niebla: recarga la página dentro de unos minutos.',
        reload: false,
      });
    },
  );

  test('a failure after the first request says that only a part was applied and reloads at the version it reached', async () => {
    const replies = [
      { ok: true as const, value: { version: 9 } },
      { ok: false as const, error: 'network' as const },
    ];
    const fog = vi.fn(async () => replies.shift() as never);
    const outcome = await sendFog(gateway({ fog }), 'b1', 8, cells(MAX_FOG_CELLS + 1), 'cover');
    expect(outcome).toStrictEqual({
      message: `${boardFailureMessage({ ok: false, error: 'network' })} Solo se ha aplicado una parte de la niebla: repite el trazo.`,
      reload: true,
      version: 9,
    });
  });
});

describe('sending a batch of edges', () => {
  const wall = { kind: 'wall' } as const;
  const steps = [
    { edge: { axis: 'vertical', index: 2 }, before: { kind: 'none' }, after: wall },
    {
      edge: { axis: 'horizontal', index: 5 },
      before: { kind: 'door', state: 'open' },
      after: wall,
    },
  ] as const;
  const answer = (changed: number, version = 9) =>
    vi.fn(async (_: unknown) => ({ ok: true as const, value: { version, changed } }));

  test('makes the batch against the version on screen and says how many edges changed', async () => {
    const edges = answer(2);
    const outcome = await sendEdges(gateway({ edges }), 'b1', 8, steps, 'make');
    expect(edges).toHaveBeenCalledWith({
      boardId: 'b1',
      version: 8,
      changes: [
        { edge: steps[0].edge, to: wall },
        { edge: steps[1].edge, to: wall },
      ],
    });
    expect(outcome).toStrictEqual({
      message: 'Cambiados 2 tramos del tablero.',
      reload: true,
      version: 9,
    });
  });

  test('says one edge in the singular', async () => {
    const outcome = await sendEdges(gateway({ edges: answer(1) }), 'b1', 8, steps, 'make');
    expect(outcome.message).toBe('Cambiado 1 tramo del tablero.');
  });

  test('undoing sends the edges as they were, and says so', async () => {
    const edges = answer(2, 10);
    const outcome = await sendEdges(gateway({ edges }), 'b1', 9, steps, 'undo');
    expect(edges).toHaveBeenCalledWith({
      boardId: 'b1',
      version: 9,
      changes: [
        { edge: steps[0].edge, to: { kind: 'none' } },
        { edge: steps[1].edge, to: { kind: 'door', state: 'open' } },
      ],
    });
    expect(outcome).toStrictEqual({
      message: 'Deshechos 2 tramos del tablero.',
      reload: true,
      version: 10,
    });
    expect((await sendEdges(gateway({ edges: answer(1) }), 'b1', 9, steps, 'undo')).message).toBe(
      'Deshecho 1 tramo del tablero.',
    );
  });

  test('a batch that changed nothing says so and does not load the board again', async () => {
    const outcome = await sendEdges(gateway({ edges: answer(0, 8) }), 'b1', 8, steps, 'make');
    expect(outcome).toStrictEqual({
      message: 'Ahí no hay nada que cambiar: ya está como lo has elegido.',
      reload: false,
      version: 8,
    });
  });

  test('a board that moved asks for the board again, and an undo says it can no longer be done', async () => {
    const stale = { ok: false as const, error: 'stale_version' as const };
    expect(
      await sendEdges(gateway({ edges: async () => stale }), 'b1', 8, steps, 'make'),
    ).toStrictEqual({
      message: boardFailureMessage(stale),
      reload: true,
    });
    expect(
      await sendEdges(gateway({ edges: async () => stale }), 'b1', 8, steps, 'undo'),
    ).toStrictEqual({
      message: 'Ya no se puede deshacer: la mesa ha cambiado.',
      reload: true,
    });
  });

  test('an undo that fails for another reason is not taken for a stale one', async () => {
    const failure: BoardFailure = { ok: false, error: 'network' };
    expect(
      await sendEdges(gateway({ edges: async () => failure }), 'b1', 8, steps, 'undo'),
    ).toStrictEqual({
      message: boardFailureMessage(failure),
      reload: false,
    });
  });

  test('a function that does not know the route, and an edge off the map, are told apart', async () => {
    const missing = await sendEdges(
      gateway({ edges: async () => ({ ok: false, error: 'not_found' }) }),
      'b1',
      8,
      steps,
      'make',
    );
    expect(missing).toStrictEqual({
      message: 'La mesa aún no sabe editar paredes: recarga la página dentro de unos minutos.',
      reload: false,
    });
    const off = await sendEdges(
      gateway({ edges: async () => ({ ok: false, error: 'out_of_bounds' }) }),
      'b1',
      8,
      steps,
      'make',
    );
    expect(off.message).toBe('Ese tramo no está en el mapa: recarga la mesa.');
  });

  test('any other refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'board_not_found' };
    expect(
      await sendEdges(gateway({ edges: async () => failure }), 'b1', 8, steps, 'make'),
    ).toStrictEqual({
      message: boardFailureMessage(failure),
      reload: false,
    });
  });
});
