import { describe, expect, test } from 'vitest';
import { createActivateHandler } from '../../../src/server/board/activateHandler';
import { BOARD, table } from './boardFixtures';

function setup() {
  const store = table({ active: false });
  const handle = createActivateHandler({ store, roles: store, activator: store });
  return { store, handle, activate: (user: string, boardId = BOARD) => handle(user, { boardId }) };
}

describe('activating a board', () => {
  test('the game master makes it the board the campaign plays on', async () => {
    const { store, activate } = setup();
    expect(await activate('gm')).toStrictEqual({ ok: true, boardId: BOARD });
    expect(store.activations).toStrictEqual([BOARD]);
    expect(store.board.active).toBe(true);
  });

  test('no version is asked for and the board is not changed', async () => {
    const { store, activate } = setup();
    await activate('gm');
    expect(store.board.version).toBe(7);
    expect(store.tokenWrites).toBe(0);
  });

  test('a player, a stranger or a board that is not there is told the board is not there', async () => {
    const { store, handle, activate } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await activate(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
    }
    expect(await handle('gm', { boardId: 'b0000000-0000-4000-8000-0000000000aa' })).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(store.activations).toStrictEqual([]);
  });

  test('a request that is not well formed is an invalid request', async () => {
    const { handle } = setup();
    expect(await handle('gm', { boardId: 'b1' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test.each([
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is %s', async (failure, error) => {
    const { store, activate } = setup();
    store.failNextActivate(failure);
    expect(await activate('gm')).toStrictEqual({ ok: false, error });
  });
});
