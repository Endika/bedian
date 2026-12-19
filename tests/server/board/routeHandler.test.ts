import { describe, expect, test } from 'vitest';
import { createRouteHandler } from '../../../src/server/board/routeHandler';
import { withTerrain } from '../../domain/board/moveFixtures';
import { createFakeWalkStore } from '../../fakes/fakeWalkStore';
import { BOARD, boardToken, T1, table } from './boardFixtures';

const GUARD = 'a0000000-0000-4000-8000-0000000000c1';
const NEIGHBOUR = 'a0000000-0000-4000-8000-0000000000c2';
const BIG = 'a0000000-0000-4000-8000-0000000000c3';

const ambient = (id: string, script: string | null, over: object = {}) =>
  boardToken({
    id,
    side: 'ambient',
    ownerId: null,
    x: 2,
    y: 2,
    label: 'Gente',
    ambientScript: script,
    ...over,
  });

function setup(over: { patrols?: string[]; terrain?: { x: number; y: number }[] } = {}) {
  const store = table();
  store.board.tokens.push(
    ambient(GUARD, 'guardia'),
    ambient(NEIGHBOUR, 'vecina', { x: 5, y: 2 }),
    ambient(BIG, 'guardia', { size: 2, x: 5, y: 4 }),
  );
  for (const at of over.terrain ?? []) {
    store.board.map = withTerrain(store.board.map, at, 'impassable');
  }
  const walks = createFakeWalkStore();
  const handle = createRouteHandler({
    store,
    roles: store,
    walks,
    patrolling: new Set(over.patrols ?? ['guardia']),
  });
  return {
    store,
    walks,
    ask: (user: string, change: Record<string, unknown> = {}) =>
      handle(user, { boardId: BOARD, tokenId: GUARD, ...change }),
  };
}

const route = [
  { x: 2, y: 2 },
  { x: 6, y: 2 },
];

describe('the route of a patrol', () => {
  test('the game master sets it, and it is the answer and what the store keeps', async () => {
    const { ask, walks } = setup();
    expect(await ask('gm', { route })).toStrictEqual({ ok: true, route });
    expect(walks.routes.get(GUARD)).toStrictEqual(route);
  });

  test('keeps only the cells it is given, and nothing else of what is sent along', async () => {
    const { ask, walks } = setup();
    await ask('gm', { route: [{ x: 2, y: 2, junk: 1 }] });
    expect(walks.routes.get(GUARD)).toStrictEqual([{ x: 2, y: 2 }]);
  });

  test('the game master reads it, none when there is none', async () => {
    const { ask, walks } = setup();
    expect(await ask('gm')).toStrictEqual({ ok: true, route: [] });
    walks.routes.set(GUARD, route);
    expect(await ask('gm')).toStrictEqual({ ok: true, route });
  });

  test('reads the route of the token asked, not another one', async () => {
    const { ask, walks } = setup();
    walks.routes.set(BIG, [{ x: 0, y: 0 }]);
    expect(await ask('gm')).toStrictEqual({ ok: true, route: [] });
  });

  test.each(['null', 'an empty list'])('%s takes it away', async (how) => {
    const { ask, walks } = setup();
    walks.routes.set(GUARD, route);
    const reply = await ask('gm', { route: how === 'null' ? null : [] });
    expect(reply).toStrictEqual({ ok: true, route: [] });
    expect(walks.routes.has(GUARD)).toBe(false);
  });

  test.each(['u1', 'u2', 'stranger'])(
    'is the answer of a board that does not exist for %s, to read and to set',
    async (user) => {
      const { ask, walks } = setup();
      const gone = { ok: false, error: 'board_not_found' };
      expect(await ask(user)).toStrictEqual(gone);
      expect(await ask(user, { route })).toStrictEqual(gone);
      expect(await ask(user, { boardId: 'b0000000-0000-4000-8000-0000000000ff' })).toStrictEqual(
        gone,
      );
      expect(walks.routes.size).toBe(0);
    },
  );

  test('a token that is not on the board is not found', async () => {
    const { ask } = setup();
    expect(await ask('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000ff' })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
  });

  test.each([
    ['of the party', T1],
    ['with a script that does not patrol', NEIGHBOUR],
  ])('a token %s has no route', async (_, tokenId) => {
    const { ask, walks } = setup();
    expect(await ask('gm', { tokenId, route })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await ask('gm', { tokenId })).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(walks.routes.size).toBe(0);
  });

  test('a token with no script has none either', async () => {
    const { ask, store } = setup();
    store.board.tokens.push(ambient('a0000000-0000-4000-8000-0000000000c4', null));
    expect(await ask('gm', { tokenId: 'a0000000-0000-4000-8000-0000000000c4' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  test.each([
    ['a body that is no request', 'x'],
    ['too many points', Array.from({ length: 21 }, () => ({ x: 1, y: 1 }))],
    ['a point that is no cell', [{ x: 'a', y: 1 }]],
  ])('refuses %s', async (_, bad) => {
    const { ask, walks } = setup();
    const asked =
      typeof bad === 'string' ? await ask('gm', { boardId: 5 }) : await ask('gm', { route: bad });
    expect(asked).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(walks.routes.size).toBe(0);
  });

  test('twenty points are not too many', async () => {
    const { ask } = setup();
    const twenty = Array.from({ length: 20 }, (_, index) => ({ x: index % 8, y: 1 }));
    expect(await ask('gm', { route: twenty })).toMatchObject({ ok: true });
  });

  test.each([
    ['left of the map', { x: -1, y: 2 }],
    ['above the map', { x: 2, y: -1 }],
    ['right of the map', { x: 8, y: 2 }],
    ['below the map', { x: 2, y: 8 }],
  ])('a point %s is out of bounds', async (_, point) => {
    const { ask, walks } = setup();
    expect(await ask('gm', { route: [route[0], point] })).toStrictEqual({
      ok: false,
      error: 'out_of_bounds',
    });
    expect(walks.routes.size).toBe(0);
  });

  test('the last row and column of the map are in bounds', async () => {
    const { ask } = setup();
    expect(
      await ask('gm', {
        route: [
          { x: 7, y: 7 },
          { x: 0, y: 0 },
        ],
      }),
    ).toMatchObject({ ok: true });
  });

  test('a token of two cells has to fit on the map', async () => {
    const { ask } = setup();
    const at = (x: number, y: number) => ask('gm', { tokenId: BIG, route: [{ x, y }] });
    expect(await at(6, 6)).toMatchObject({ ok: true });
    expect(await at(7, 6)).toStrictEqual({ ok: false, error: 'out_of_bounds' });
    expect(await at(6, 7)).toStrictEqual({ ok: false, error: 'out_of_bounds' });
  });

  test('a point where it cannot stand is blocked', async () => {
    const { ask, walks } = setup({ terrain: [{ x: 4, y: 4 }] });
    expect(await ask('gm', { route: [route[0], { x: 4, y: 4 }] })).toStrictEqual({
      ok: false,
      error: 'cell_blocked',
    });
    expect(walks.routes.size).toBe(0);
  });

  test('a token of two cells cannot stand with a cell of it on ground it cannot', async () => {
    const { ask } = setup({ terrain: [{ x: 4, y: 4 }] });
    expect(await ask('gm', { tokenId: BIG, route: [{ x: 3, y: 3 }] })).toStrictEqual({
      ok: false,
      error: 'cell_blocked',
    });
  });

  test.each([
    ['not_found', 'token_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a write that fails as %s is %s', async (failure, error) => {
    const { ask, walks } = setup();
    walks.failWith(failure);
    expect(await ask('gm', { route })).toStrictEqual({ ok: false, error });
  });

  test('the board keeps its version: a player is shown nothing different', async () => {
    const { ask, store } = setup();
    const before = store.board.version;
    await ask('gm', { route });
    expect(store.board.version).toBe(before);
  });
});
