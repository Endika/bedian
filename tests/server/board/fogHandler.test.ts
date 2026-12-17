import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { emptyFog, isExplored, paintFogCells } from '../../../src/domain/board/fog/FogMemory';
import { createFogHandler } from '../../../src/server/board/fogHandler';
import { createViewHandler } from '../../../src/server/board/viewHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { BOARD, board, FOE, table, visionFor, walledAcross } from './boardFixtures';

type Mode = 'cover' | 'reveal';

const foggy = () => ({ ...openMap(8, 8), fog: true });

function setup(store = table({}, foggy())) {
  const fog = createFogHandler({ store, roles: store });
  return {
    store,
    fog: (
      user: string,
      cells: number[][],
      mode: Mode = 'reveal',
      version = store.board.version,
      boardId = BOARD,
    ) => fog(user, { boardId, version, cells, mode }),
    explored: (x: number, y: number) => isExplored(store.fog, y * 8 + x),
  };
}

describe('the fog brush', () => {
  test('revealing makes the cells explored for the party and moves the version once', async () => {
    const { store, fog, explored } = setup();
    const reply = await fog('gm', [
      [0, 0],
      [7, 7],
      [3, 2],
    ]);
    expect(reply).toStrictEqual({ ok: true, version: 8 });
    expect([explored(0, 0), explored(7, 7), explored(3, 2), explored(1, 1)]).toStrictEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(store.board.version).toBe(8);
  });

  test('covering takes the cells back to unexplored and leaves the others', async () => {
    const { store, fog, explored } = setup();
    store.fog = paintFogCells(emptyFog(8, 8), [0, 1, 9], true);
    expect(await fog('gm', [[1, 0]], 'cover')).toStrictEqual({ ok: true, version: 8 });
    expect([explored(0, 0), explored(1, 0), explored(1, 1)]).toStrictEqual([true, false, true]);
  });

  test('cells repeated in a stroke count once, and the last cell of the map is in', async () => {
    const { fog, explored } = setup();
    expect(
      await fog('gm', [
        [7, 7],
        [7, 7],
      ]),
    ).toMatchObject({ ok: true });
    expect(explored(7, 7)).toBe(true);
  });

  test('a stroke that changes nothing writes nothing and keeps the version', async () => {
    const { store, fog } = setup();
    const covered = await fog('gm', [[2, 2]], 'cover');
    expect(covered).toStrictEqual({ ok: true, version: 7 });
    store.fog = paintFogCells(store.fog, [18], true);
    expect(await fog('gm', [[2, 2]], 'reveal')).toStrictEqual({ ok: true, version: 7 });
    expect(store.board.version).toBe(7);
  });

  test('a stroke that changes only some cells is written', async () => {
    const { store, fog } = setup();
    store.fog = paintFogCells(store.fog, [18], true);
    expect(
      await fog('gm', [
        [2, 2],
        [3, 2],
      ]),
    ).toStrictEqual({ ok: true, version: 8 });
    expect(
      await fog(
        'gm',
        [
          [0, 0],
          [2, 2],
        ],
        'cover',
      ),
    ).toStrictEqual({ ok: true, version: 9 });
  });

  test('a player of the campaign is forbidden and the fog stays as it was', async () => {
    const { store, fog } = setup();
    expect(await fog('u1', [[0, 0]])).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(store.fog).toStrictEqual(emptyFog(8, 8));
    expect(store.board.version).toBe(7);
  });

  test('someone outside the campaign, a player on a board that is not played, and a board that is not there are told it is not there', async () => {
    const { store, fog } = setup();
    expect(await fog('stranger', [[0, 0]])).toStrictEqual({ ok: false, error: 'board_not_found' });
    store.board.active = false;
    expect(await fog('u1', [[0, 0]])).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(
      await fog('gm', [[0, 0]], 'reveal', 7, 'b0000000-0000-4000-8000-0000000000ff'),
    ).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await fog('gm', [[0, 0]])).toMatchObject({ ok: true });
  });

  test('the version of the body is not what the stroke is judged against: an old one still paints', async () => {
    const { store, fog, explored } = setup();
    expect(await fog('gm', [[2, 2]], 'reveal', 1)).toStrictEqual({ ok: true, version: 8 });
    expect(explored(2, 2)).toBe(true);
    expect(store.board.version).toBe(8);
  });

  test('a board that moves between the read and the write is read and written once more', async () => {
    const { store, fog, explored } = setup();
    const save = store.saveFog;
    let tries = 0;
    store.saveFog = async (...args) => {
      tries += 1;
      if (tries === 1) {
        store.board.version += 1;
        return { ok: false, error: 'stale' };
      }
      return save(...args);
    };
    expect(await fog('gm', [[2, 2]])).toStrictEqual({ ok: true, version: 9 });
    expect(tries).toBe(2);
    expect(explored(2, 2)).toBe(true);
  });

  test('a board that keeps moving is stale after the second try', async () => {
    const { store, fog } = setup();
    let tries = 0;
    store.saveFog = async () => {
      tries += 1;
      return { ok: false, error: 'stale' };
    };
    expect(await fog('gm', [[2, 2]])).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(tries).toBe(2);
  });

  test('a map without fog has nothing to paint', async () => {
    const store = table();
    const { fog } = setup(store);
    expect(await fog('gm', [[2, 2]])).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(store.fog).toStrictEqual(emptyFog(8, 8));
  });

  test('a stored memory that cannot be read is not wiped by a stroke', async () => {
    const { store, fog } = setup();
    store.fogUnreadable = true;
    store.fog = paintFogCells(emptyFog(8, 8), [1], true);
    expect(await fog('gm', [[2, 2]])).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(isExplored(store.fog, 1)).toBe(true);
    expect(store.board.version).toBe(7);
  });

  test.each([
    ['a negative x', [[-1, 0]]],
    ['a negative y', [[0, -1]]],
    ['x past the width', [[8, 0]]],
    ['y past the height', [[0, 8]]],
    [
      'one cell outside among good ones',
      [
        [0, 0],
        [8, 8],
      ],
    ],
  ])('refuses %s as out of bounds', async (_, cells) => {
    const { store, fog } = setup();
    expect(await fog('gm', cells)).toStrictEqual({ ok: false, error: 'out_of_bounds' });
    expect(store.fog).toStrictEqual(emptyFog(8, 8));
  });

  test('refuses a body that is not a stroke', async () => {
    const { store } = setup();
    const handler = createFogHandler({ store, roles: store });
    expect(await handler('gm', { boardId: BOARD })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test.each([
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is answered %s', async (failure, error) => {
    const { store, fog } = setup();
    store.failNextWrite(failure);
    expect(await fog('gm', [[0, 0]])).toStrictEqual({ ok: false, error });
  });
});

describe('what the party is shown afterwards', () => {
  const ANA = 'd0000000-0000-4000-8000-000000000001';

  async function partyView(store: ReturnType<typeof table>) {
    const view = createViewHandler({
      store,
      roles: store,
      seats: store,
      visionFor,
      encode: { map: packMap, fog: encodeFog },
    });
    store.setRole(ANA, 'player');
    const reply = await view('gm', { boardId: BOARD, as: 'party' });
    if (!reply.ok) throw new Error('no view');
    return reply;
  }

  test('a revealed cell is in the memory the party is sent', async () => {
    const store = table({}, walledAcross());
    const { fog } = setup(store);
    await fog('gm', [[7, 7]]);
    const reply = await partyView(store);
    expect(reply.fog).toBe(encodeFog(store.fog));
    expect(isExplored(store.fog, 63)).toBe(true);
  });

  test('revealing a room shows no foe in it, and a secret door stays a wall', async () => {
    let map = { ...walledAcross() };
    map = withEdge(map, { x: 0, y: 5 }, { x: 0, y: 6 }, { kind: 'secretDoor', state: 'closed' });
    const store = table({}, map);
    const { fog } = setup(store);
    store.board.tokens.find((token) => token.id === FOE)!.visibleToParty = false;
    const cells = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)]);
    await fog('gm', cells);
    const reply = await partyView(store);
    expect(reply.tokens.some((token) => token.id === FOE)).toBe(false);
    expect(JSON.stringify(reply.map)).not.toContain('secretDoor');
  });

  test('covering a cell does not touch what the tokens see: the next sight adds it back', async () => {
    const store = table({}, foggy());
    const { fog, explored } = setup(store);
    store.fog = paintFogCells(emptyFog(8, 8), [9], true);
    await fog('gm', [[1, 1]], 'cover');
    expect(explored(1, 1)).toBe(false);
    expect(board().tokens[0]).toMatchObject({ x: 1, y: 1 });
  });
});
