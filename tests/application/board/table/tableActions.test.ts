import { describe, expect, test, vi } from 'vitest';
import type { BoardFailure, BoardGateway } from '../../../../src/application/board/BoardGateway';
import { boardFailureMessage } from '../../../../src/application/board/boardMessages';
import {
  refusalOf,
  sendDoor,
  sendMove,
} from '../../../../src/application/board/table/tableActions';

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
    const outcome = await sendMove(gateway({ move }), 'b1', 4, 't1', path, null);
    expect(move).toHaveBeenCalledWith({ boardId: 'b1', tokenId: 't1', path, version: 4 });
    expect(outcome).toStrictEqual({ message: 'Te mueves 15 pies.', reload: true });
  });

  test("names the token when it is not the person's own", async () => {
    const move = async () => ({ ok: true as const, value: { version: 10, cost: 10, tokens: [] } });
    const outcome = await sendMove(gateway({ move }), 'b1', 4, 't1', [], 'Remedios');
    expect(outcome.message).toBe('Remedios se mueve 10 pies.');
  });

  test('a refusal says why and leaves the board as it is', async () => {
    const failure: BoardFailure = { ok: false, error: 'move_refused', reason: 'occupied', step: 1 };
    const outcome = await sendMove(gateway({ move: async () => failure }), 'b1', 9, 't1', [], null);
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
      );
      expect(outcome.reload).toBe(false);
    },
  );
});

describe('sending a door', () => {
  test('an open door is asked to close, and the answer names the state', async () => {
    const door = vi.fn(async () => ({
      ok: true as const,
      value: { version: 10, edge, state: 'closed' as const },
    }));
    const outcome = await sendDoor(gateway({ door }), 'b1', { edge, state: 'open' });
    expect(door).toHaveBeenCalledWith({ boardId: 'b1', edge, action: 'close' });
    expect(outcome).toStrictEqual({ message: 'Puerta cerrada.', reload: true });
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
