import { describe, expect, test, vi } from 'vitest';
import type {
  BoardFailure,
  BoardGateway,
  BoardResult,
  ViewAnswer,
} from '../../../../src/application/board/BoardGateway';
import { boardErrorMessage } from '../../../../src/application/board/boardMessages';
import {
  WENT_TO_BOARD_MESSAGE,
  WENT_TO_NEW_BOARD_MESSAGE,
} from '../../../../src/application/board/goToPlace';
import type { DossierRepository } from '../../../../src/application/campaign/dossier/DossierRepository';
import { bringGroupToScene } from '../../../../src/application/campaign/play/bringGroup';
import {
  NO_GROUP_MESSAGE,
  NO_ROOM_FOR_GROUP_REASON,
  SCENE_NOT_NOTED_MESSAGE,
} from '../../../../src/application/campaign/play/playMessages';
import { openMap } from '../../../domain/board/moveFixtures';
import { boardToken } from '../../../server/board/boardFixtures';

const CAMPAIGN = 'c1';
const SCENE = 's1';
const MAP = 'm1';
const FROM = 'board-from';
const TO = 'board-to';

const fail = (error: BoardFailure['error'] = 'network'): BoardFailure =>
  ({ ok: false, error }) as BoardFailure;

const view = (overrides: Partial<ViewAnswer>, size = 8): ViewAnswer => ({
  version: 3,
  viewer: 'gm',
  map: { ...openMap(size, size), fog: false },
  fog: { explored: new Uint8Array(0), width: 0, height: 0 } as never,
  tokens: [],
  viewers: [],
  ...overrides,
});

const party = [
  boardToken({ id: 'p1', x: 1, y: 1 }),
  boardToken({ id: 'p2', x: 2, y: 1, label: 'Bran' }),
];
const foe = boardToken({ id: 'f1', side: 'foe', ownerId: null, x: 5, y: 5 });
const copy = boardToken({ id: 'c1', x: 3, y: 3, copyOf: 'p1' });

type Script = {
  boards?: BoardResult<{ id: string; active: boolean }[]>;
  went?: BoardResult<{ boardId: string; created: boolean }>;
  views?: Record<string, BoardResult<ViewAnswer>>;
  placed?: BoardResult<{ version: number; tokenIds: string[]; tokens: [] }>;
  removed?: BoardResult<{ version: number; tokens: [] }>;
  noted?: Awaited<ReturnType<DossierRepository['setCurrentScene']>>;
};

function setup(script: Script = {}) {
  const board = {
    listBoards: vi.fn(
      async () => script.boards ?? { ok: true, value: [{ id: FROM, active: true }] },
    ),
    goToMap: vi.fn(async () => script.went ?? { ok: true, value: { boardId: TO, created: true } }),
    viewAs: vi.fn(async ({ boardId }: { boardId: string }) => {
      const wanted = script.views?.[boardId];
      if (wanted) return wanted;
      return { ok: true, value: view(boardId === FROM ? { tokens: [...party, foe, copy] } : {}) };
    }),
    placeMany: vi.fn(
      async () => script.placed ?? { ok: true, value: { version: 4, tokenIds: [], tokens: [] } },
    ),
    remove: vi.fn(async () => script.removed ?? { ok: true, value: { version: 5, tokens: [] } }),
  };
  const dossiers = {
    setCurrentScene: vi.fn(async () => script.noted ?? { ok: true, value: null }),
  };
  const run = () =>
    bringGroupToScene(
      {
        board: board as unknown as BoardGateway,
        dossiers: dossiers as unknown as DossierRepository,
      },
      CAMPAIGN,
      SCENE,
      MAP,
    );
  return { board, dossiers, run };
}

const asks = (call: unknown) => (call as [Record<string, unknown>])[0];

describe('taking the table to the scene', () => {
  test('asks to go to the map of the campaign and notes the scene', async () => {
    const { board, dossiers, run } = setup();
    await run();
    expect(board.goToMap).toHaveBeenCalledWith(CAMPAIGN, MAP);
    expect(dossiers.setCurrentScene).toHaveBeenCalledWith(CAMPAIGN, SCENE);
  });

  test('says nothing was done and notes nothing when the board cannot be reached', async () => {
    const { board, dossiers, run } = setup({ went: fail('map_not_found') });
    expect(await run()).toStrictEqual({ ok: false, message: boardErrorMessage('map_not_found') });
    expect(dossiers.setCurrentScene).not.toHaveBeenCalled();
    expect(board.viewAs).not.toHaveBeenCalled();
  });

  test('is on the board even if the scene could not be noted, and says so', async () => {
    const { run } = setup({
      boards: { ok: true, value: [] },
      went: { ok: true, value: { boardId: TO, created: false } },
      noted: { ok: false, error: 'network' },
    });
    expect(await run()).toStrictEqual({
      ok: true,
      message: `${WENT_TO_BOARD_MESSAGE} ${SCENE_NOT_NOTED_MESSAGE}`,
    });
  });

  test('moves nobody when the table was on no board, or cannot be told where it was', async () => {
    for (const boards of [
      { ok: true, value: [{ id: 'other', active: false }] },
      fail(),
    ] as NonNullable<Script['boards']>[]) {
      const { board, run } = setup({ boards });
      expect(await run()).toStrictEqual({ ok: true, message: WENT_TO_NEW_BOARD_MESSAGE });
      expect(board.viewAs).not.toHaveBeenCalled();
    }
  });

  test('moves nobody when the table is on that board already', async () => {
    const { board, run } = setup({ boards: { ok: true, value: [{ id: TO, active: true }] } });
    expect(await run()).toStrictEqual({ ok: true, message: WENT_TO_NEW_BOARD_MESSAGE });
    expect(board.viewAs).not.toHaveBeenCalled();
  });
});

describe('bringing the party', () => {
  test('puts the tokens of the party, and only them, on the new board and takes them off the old one', async () => {
    const { board, run } = setup();
    const outcome = await run();
    expect(outcome.ok).toBe(true);
    expect(outcome.message).toContain('Pegadas 2 fichas.');
    expect(outcome.message).toContain('Se han quitado del tablero de origen.');
    const placed = asks(board.placeMany.mock.calls[0]);
    expect(placed.boardId).toBe(TO);
    expect(placed.version).toBe(3);
    expect((placed.tokens as { label: string }[]).map((token) => token.label)).toStrictEqual([
      'Aldara',
      'Bran',
    ]);
    expect(board.remove.mock.calls.map((call) => asks(call).tokenId)).toStrictEqual(['p1', 'p2']);
    expect(board.remove.mock.calls.every((call) => asks(call).boardId === FROM)).toBe(true);
    expect(board.viewAs.mock.calls.map((call) => asks(call))).toStrictEqual([
      { boardId: FROM, viewer: 'gm' },
      { boardId: TO, viewer: 'gm' },
      { boardId: FROM, viewer: 'gm' },
    ]);
  });

  test('keeps the formation of the group, around the centre of the map', async () => {
    const { board, run } = setup();
    await run();
    const placed = asks(board.placeMany.mock.calls[0]);
    expect((placed.tokens as { x: number; y: number }[]).map(({ x, y }) => [x, y])).toStrictEqual([
      [3, 3],
      [4, 3],
    ]);
  });

  test('tells there was nobody to bring, and asks for nothing of the new board', async () => {
    const { board, run } = setup({
      views: { [FROM]: { ok: true, value: view({ tokens: [foe, copy] }) } },
    });
    expect(await run()).toStrictEqual({ ok: true, message: NO_GROUP_MESSAGE });
    expect(board.viewAs).toHaveBeenCalledTimes(1);
    expect(board.placeMany).not.toHaveBeenCalled();
  });

  test('leaves the group where it was when either board cannot be read', async () => {
    for (const board of [FROM, TO]) {
      const { board: gateway, run } = setup({
        views: {
          [board]: fail('board_not_found'),
          ...(board === TO ? { [FROM]: { ok: true, value: view({ tokens: party }) } } : {}),
        } as never,
      });
      const outcome = await run();
      expect(outcome.ok).toBe(true);
      expect(outcome.message).toContain('el grupo no ha podido cruzar');
      expect(outcome.message).toContain(boardErrorMessage('board_not_found'));
      expect(gateway.placeMany).not.toHaveBeenCalled();
    }
  });

  test('says the group does not fit when the new map has no room for it', async () => {
    const blocked = Array.from({ length: 4 }, (_, index) =>
      boardToken({ id: `w${index}`, side: 'foe', x: index % 2, y: Math.floor(index / 2) }),
    );
    const { board, run } = setup({
      views: {
        [TO]: { ok: true, value: view({ tokens: blocked }, 1) },
      },
    });
    const outcome = await run();
    expect(outcome.message).toContain(NO_ROOM_FOR_GROUP_REASON);
    expect(board.placeMany).not.toHaveBeenCalled();
  });

  test('keeps the group where it was when the new board refuses it', async () => {
    const { board, run } = setup({ placed: fail('board_full') });
    const outcome = await run();
    expect(outcome.ok).toBe(true);
    expect(outcome.message).toContain('el grupo no ha podido cruzar');
    expect(outcome.message).toContain(boardErrorMessage('board_full'));
    expect(board.remove).not.toHaveBeenCalled();
  });

  test('says how far the removal got when the old board keeps some tokens', async () => {
    const { run } = setup({ removed: fail('unknown') });
    const outcome = await run();
    expect(outcome.ok).toBe(true);
    expect(outcome.message).toContain('Pegadas 2 fichas.');
    expect(outcome.message).toContain('No se han podido quitar todas');
  });
});
