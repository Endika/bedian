import { describe, expect, test } from 'vitest';
import { createAmbientHandler } from '../../../src/server/board/ambientHandler';
import type { LoadedBoard, WriteResult } from '../../../src/server/board/ports';
import { BOARD, table } from './boardFixtures';

function setup(over: { fighting?: boolean; written?: WriteResult } = {}) {
  const store = table();
  const walks: { board: LoadedBoard; again: boolean }[] = [];
  const asked: string[] = [];
  const handle = createAmbientHandler({
    store,
    roles: store,
    async walk(board, again) {
      walks.push({ board, again });
      return over.written ?? { ok: true, version: board.version + 1 };
    },
    async fighting(campaignId) {
      asked.push(campaignId);
      return over.fighting ?? false;
    },
  });
  return {
    store,
    walks,
    asked,
    press: (user: string, change: Record<string, unknown> = {}) =>
      handle(user, { boardId: BOARD, version: store.board.version, ...change }),
  };
}

describe('setting the townsfolk walking', () => {
  test('the game master walks them again, and the answer is the new version', async () => {
    const { store, press, walks } = setup();
    expect(await press('gm')).toStrictEqual({ ok: true, version: store.board.version + 1 });
    expect(walks).toHaveLength(1);
    expect(walks[0]?.board.id).toBe(BOARD);
    expect(walks[0]?.again).toBe(true);
  });

  test.each(['u1', 'u2', 'stranger'])(
    'is the answer of a board that does not exist for %s, and nobody walks',
    async (user) => {
      const { press, walks } = setup();
      expect(await press(user)).toStrictEqual({ ok: false, error: 'board_not_found' });
      expect(await press(user, { boardId: 'b0000000-0000-4000-8000-0000000000ff' })).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
      expect(walks).toStrictEqual([]);
    },
  );

  test('a second press with the version of the first finds the board moved: one walk', async () => {
    const { store, press, walks } = setup();
    const version = store.board.version;
    await press('gm');
    store.board.version = version + 1;
    expect(await press('gm', { version })).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(walks).toHaveLength(1);
  });

  test.each([
    ['no board', { boardId: 5 }],
    ['no version', { version: 0 }],
  ])('refuses a request with %s', async (_, change) => {
    const { press, walks } = setup();
    expect(await press('gm', change)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(walks).toStrictEqual([]);
  });

  test('in a combat nobody moves, and a player is told nothing of it', async () => {
    const { store, press, walks, asked } = setup({ fighting: true });
    expect(await press('gm')).toStrictEqual({ ok: false, error: 'in_combat' });
    expect(await press('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(walks).toStrictEqual([]);
    expect(asked).toStrictEqual([store.board.campaignId]);
  });

  test.each([
    ['stale', 'stale_version'],
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a walk that is refused as %s is %s', async (error, expected) => {
    const { press } = setup({ written: { ok: false, error } });
    expect(await press('gm')).toStrictEqual({ ok: false, error: expected });
  });
});
