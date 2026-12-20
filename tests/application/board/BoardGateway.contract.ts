import { describe, expect, test } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import { edgeAt } from '../../../src/domain/board/doors';
import { verticalIndex } from '../../../src/domain/board/edges';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { BOARD, board, FOE, T1, T2 } from '../../server/board/boardFixtures';

/** Players Ana (u1) and Ben (u2), a game master `gm` and an outsider; the board is at version 7. */
const ANA = 'd0000000-0000-4000-8000-000000000001';
const STRANGER = 'd0000000-0000-4000-8000-0000000000ff';

export type BoardFactory = (initial: ReturnType<typeof board>) => {
  as(userId: string): BoardGateway;
  join(userId: string, role: 'gm' | 'player'): void;
};

const DOOR = { axis: 'vertical', index: verticalIndex(8, 2, 1) } as const;
const walled = () =>
  withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state: 'closed' });

function start(make: BoardFactory, map = openMap(8, 8)) {
  const table = make(board({}, map));
  table.join('u1', 'player');
  table.join('u2', 'player');
  table.join('gm', 'gm');
  table.join(ANA, 'player');
  return table;
}

const orco = (overrides: Record<string, unknown> = {}) => ({
  boardId: BOARD,
  version: 7,
  token: {
    label: 'Gárgola',
    side: 'foe',
    category: 'medium',
    x: 3,
    y: 2,
    speedFeet: 30,
    hidden: false,
    ...overrides,
  },
});
const place = (overrides: Record<string, unknown> = {}, version = 7) =>
  ({ ...orco(overrides), version }) as ReturnType<typeof orco> &
    Parameters<BoardGateway['place']>[0];

const move = (tokenId: string, path: [number, number][], version = 7) => ({
  boardId: BOARD,
  tokenId,
  path: path.map(([x, y]) => ({ x, y })),
  version,
});

/** What every `BoardGateway` must do, whether the board is a fake or the real function. */
export function describeBoardGateway(name: string, make: BoardFactory): void {
  describe(`${name} as board gateway`, () => {
    test('the owner moves their token and gets the new version, the cost and the tokens they see', async () => {
      const reply = await start(make)
        .as('u1')
        .move(
          move(T1, [
            [2, 1],
            [3, 1],
          ]),
        );
      expect(reply.ok && [reply.value.version, reply.value.cost]).toStrictEqual([8, 10]);
      expect(reply.ok && reply.value.tokens.find((t) => t.id === T1)).toMatchObject({ x: 3, y: 1 });
      expect(reply.ok && reply.value.tokens.some((t) => t.label === 'Sombra')).toBe(false);
    });

    test('moving the token of someone else is refused', async () => {
      expect(
        await start(make)
          .as('u1')
          .move(move(T2, [[5, 6]])),
      ).toStrictEqual({
        ok: false,
        error: 'not_your_token',
      });
    });

    test('a move on an old version is refused, even a good one', async () => {
      const table = start(make);
      expect(await table.as('u1').move(move(T1, [[2, 1]]))).toMatchObject({ ok: true });
      expect(await table.as('u2').move(move(T2, [[5, 6]]))).toStrictEqual({
        ok: false,
        error: 'stale_version',
      });
    });

    test('a path through a wall is refused with its rule and its step', async () => {
      const table = start(
        make,
        withEdge(openMap(8, 8), { x: 2, y: 1 }, { x: 3, y: 1 }, { kind: 'wall' }),
      );
      expect(
        await table.as('u1').move(
          move(T1, [
            [2, 1],
            [3, 1],
          ]),
        ),
      ).toStrictEqual({
        ok: false,
        error: 'move_refused',
        reason: 'blocked_by_wall',
        step: 1,
      });
    });

    test('a secret door the player does not know holds like a wall', async () => {
      const map = withEdge(
        openMap(8, 8),
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { kind: 'secretDoor', state: 'open' },
      );
      expect(
        await start(make, map)
          .as('u1')
          .move(move(T1, [[2, 1]])),
      ).toStrictEqual({
        ok: false,
        error: 'move_refused',
        reason: 'blocked_by_wall',
        step: 0,
      });
    });

    test('someone outside the campaign finds no board', async () => {
      expect(
        await start(make)
          .as('stranger')
          .move(move(T1, [[2, 1]])),
      ).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
    });

    test('a request that is not well formed is an invalid request', async () => {
      expect(await start(make).as('u1').move(move(T1, []))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    });

    test('a player beside a closed door opens it, and from afar cannot', async () => {
      const table = start(make, walled());
      const request = { boardId: BOARD, edge: DOOR, action: 'open' } as const;
      expect(await table.as('u2').door(request)).toStrictEqual({
        ok: false,
        error: 'too_far_from_door',
      });
      expect(await table.as('u1').door(request)).toStrictEqual({
        ok: true,
        value: { version: 8, edge: DOOR, state: 'open' },
      });
    });

    test('a locked door and a wall do not open', async () => {
      const locked = withEdge(
        openMap(8, 8),
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { kind: 'door', state: 'locked' },
      );
      const request = { boardId: BOARD, edge: DOOR, action: 'open' } as const;
      expect(await start(make, locked).as('u1').door(request)).toStrictEqual({
        ok: false,
        error: 'door_locked',
      });
      const wall = withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'wall' });
      expect(await start(make, wall).as('u1').door(request)).toStrictEqual({
        ok: false,
        error: 'not_a_door',
      });
    });

    test('the game master changes edges and the party sees them, a secret door as a wall; a player cannot', async () => {
      const table = start(make);
      const secret = { axis: 'vertical', index: verticalIndex(8, 4, 4) } as const;
      const changes = [
        { edge: DOOR, to: { kind: 'wall' } },
        { edge: secret, to: { kind: 'secretDoor', state: 'closed' } },
      ] as const;
      expect(await table.as('u1').edges({ boardId: BOARD, version: 7, changes })).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
      expect(await table.as('gm').edges({ boardId: BOARD, version: 7, changes })).toStrictEqual({
        ok: true,
        value: { version: 8, changed: 2 },
      });
      expect(await table.as('gm').edges({ boardId: BOARD, version: 7, changes })).toStrictEqual({
        ok: false,
        error: 'stale_version',
      });
      const asParty = await table.as('u1').viewAs({ boardId: BOARD, viewer: 'party' });
      const asGm = await table.as('gm').viewAs({ boardId: BOARD, viewer: 'gm' });
      if (!asParty.ok || !asGm.ok) throw new Error('the views must be there');
      expect(edgeAt(asParty.value.map, DOOR)).toStrictEqual({ kind: 'wall' });
      expect(edgeAt(asParty.value.map, secret)).toStrictEqual({ kind: 'wall' });
      expect(edgeAt(asGm.value.map, secret)).toStrictEqual({ kind: 'secretDoor', state: 'closed' });
    });

    test('the game master sees as the party, with the secret door as a wall, the fog and only shown tokens', async () => {
      const map = withEdge(
        { ...openMap(8, 8), fog: true },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { kind: 'secretDoor', state: 'closed' },
      );
      const reply = await start(make, map).as('gm').viewAs({ boardId: BOARD, viewer: 'party' });
      if (!reply.ok) throw new Error('the game master should be answered');
      expect(reply.value.version).toBe(7);
      expect(reply.value.viewer).toBe('party');
      expect(edgeAt(reply.value.map, DOOR)).toStrictEqual({ kind: 'wall' });
      expect(reply.value.map.tokens).toStrictEqual([]);
      expect(reply.value.fog).toStrictEqual(emptyFog(8, 8));
      expect(reply.value.tokens.map((token) => token.label)).toStrictEqual([
        'Aldara',
        'Bran',
        'Orco',
      ]);
    });

    test('the game master sees the whole board, secret door and hidden foe included', async () => {
      const map = withEdge(
        { ...openMap(8, 8), fog: true },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { kind: 'secretDoor', state: 'closed' },
      );
      const table = start(make, map);
      const reply = await table.as('gm').viewAs({ boardId: BOARD, viewer: 'gm' });
      if (!reply.ok) throw new Error('the game master should be answered');
      expect(reply.value.viewer).toBe('gm');
      expect(edgeAt(reply.value.map, DOOR)).toStrictEqual({ kind: 'secretDoor', state: 'closed' });
      expect(reply.value.tokens.length).toBeGreaterThan(3);
      expect(await table.as('u1').viewAs({ boardId: BOARD, viewer: 'gm' })).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
    });

    test('the game master sees as a player of the campaign, and as nobody else', async () => {
      const table = start(make);
      const as = table.as('gm');
      expect(await as.viewAs({ boardId: BOARD, viewer: ANA })).toMatchObject({
        ok: true,
        value: { viewer: ANA },
      });
      expect(await as.viewAs({ boardId: BOARD, viewer: STRANGER })).toStrictEqual({
        ok: false,
        error: 'player_not_found',
      });
    });

    test('a player asking for a view is answered as the party, and for another player finds no board', async () => {
      const table = start(make);
      const asked = await table.as('u1').viewAs({ boardId: BOARD, viewer: 'party' });
      expect(asked).toMatchObject({ ok: true, value: { viewer: 'party' } });
      expect(await table.as('u1').viewAs({ boardId: BOARD, viewer: ANA })).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
    });

    test('an outsider asking for a view finds no board', async () => {
      expect(
        await start(make).as('stranger').viewAs({ boardId: BOARD, viewer: 'party' }),
      ).toStrictEqual({ ok: false, error: 'board_not_found' });
    });

    test('what the map hides is told whole to the game master and, to a player, only what their tokens found', async () => {
      const zone = {
        id: 'z1',
        kind: 'trap',
        name: 'Losa',
        dc: 15,
        skillId: null,
        cells: [10],
      } as const;
      const table = start(make, { ...openMap(8, 8), zones: [zone] });
      expect(await table.as('gm').secrets({ boardId: BOARD, viewer: 'gm' })).toStrictEqual({
        ok: true,
        value: {
          version: 7,
          viewer: 'gm',
          view: 'gm',
          zones: [{ ...zone, cells: [10], marks: [] }],
        },
      });
      expect(await table.as('gm').secrets({ boardId: BOARD, viewer: 'party' })).toStrictEqual({
        ok: true,
        value: { version: 7, viewer: 'party', view: 'found', zones: [] },
      });
      expect(await table.as('u1').secrets({ boardId: BOARD, viewer: 'party' })).toStrictEqual({
        ok: true,
        value: { version: 7, viewer: 'party', view: 'found', zones: [] },
      });
    });

    test('the game master acts on a zone that hides something, and nobody else does', async () => {
      const zone = {
        id: 'z1',
        kind: 'trap',
        name: 'Losa',
        dc: 15,
        skillId: null,
        cells: [10],
      } as const;
      const table = start(make, { ...openMap(8, 8), zones: [zone] });
      const ask = (zoneId: string, action: 'found' | 'rearm') => ({
        boardId: BOARD,
        zoneId,
        action,
      });
      expect(await table.as('gm').secretAct(ask('z1', 'found'))).toStrictEqual({
        ok: true,
        value: {},
      });
      expect(await table.as('gm').secretAct(ask('z9', 'found'))).toStrictEqual({
        ok: false,
        error: 'zone_not_found',
      });
      expect(await table.as('u1').secretAct(ask('z1', 'found'))).toStrictEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await table.as('stranger').secretAct(ask('z1', 'found'))).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
    });

    test('what the map hides is not told to a player who asks as the master or as another, nor to an outsider', async () => {
      const table = start(make);
      const notThere = { ok: false, error: 'board_not_found' };
      expect(await table.as('u1').secrets({ boardId: BOARD, viewer: 'gm' })).toStrictEqual(
        notThere,
      );
      expect(await table.as('u1').secrets({ boardId: BOARD, viewer: ANA })).toStrictEqual(notThere);
      expect(await table.as('stranger').secrets({ boardId: BOARD, viewer: 'party' })).toStrictEqual(
        notThere,
      );
      expect(await table.as('gm').secrets({ boardId: BOARD, viewer: STRANGER })).toStrictEqual({
        ok: false,
        error: 'player_not_found',
      });
    });

    test('the view changes nothing: the board stays at its version', async () => {
      const table = start(make);
      await table.as('gm').viewAs({ boardId: BOARD, viewer: 'party' });
      expect(await table.as('u1').move(move(T1, [[2, 1]]))).toMatchObject({ ok: true });
    });

    test('the game master places a token, which the players are then shown, and the new version comes back', async () => {
      const table = start(make);
      const placed = await table.as('gm').place(place({ side: 'ambient' }));
      expect(placed.ok && placed.value.version).toBeGreaterThan(7);
      expect(placed.ok && placed.value.tokens).toHaveLength(5);
      const seen = await table.as('u1').viewAs({ boardId: BOARD, viewer: 'party' });
      expect(seen.ok && seen.value.tokens.some((token) => token.label === 'Gárgola')).toBe(true);
    });

    test('a token placed hidden is not shown to the players, and is to the game master', async () => {
      const table = start(make);
      const placed = await table.as('gm').place(place({ hidden: true }));
      expect(placed.ok && placed.value.version).toBeGreaterThan(7);
      const players = await table.as('u1').viewAs({ boardId: BOARD, viewer: 'party' });
      expect(players.ok && players.value.tokens.some((token) => token.label === 'Gárgola')).toBe(
        false,
      );
      const master = await table.as('gm').viewAs({ boardId: BOARD, viewer: 'gm' });
      expect(master.ok && master.value.tokens.some((token) => token.label === 'Gárgola')).toBe(
        true,
      );
    });

    test('placing needs the game master, a cell on the map that is free, and the version the board has', async () => {
      const table = start(make);
      expect(await table.as('u1').place(place())).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
      expect(await table.as('gm').place(place({ x: 8 }))).toStrictEqual({
        ok: false,
        error: 'out_of_bounds',
      });
      expect(await table.as('gm').place(place({ x: 1, y: 1 }))).toStrictEqual({
        ok: false,
        error: 'cell_occupied',
      });
      expect(await table.as('gm').place(place({ label: ' ' }))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
      expect(await table.as('gm').place(place({}, 6))).toStrictEqual({
        ok: false,
        error: 'stale_version',
      });
    });

    test('the game master takes a token off, and the next screen on the old version is turned back', async () => {
      const table = start(make);
      const removed = await table.as('gm').remove({ boardId: BOARD, tokenId: FOE, version: 7 });
      expect(removed.ok && removed.value.version).toBeGreaterThan(7);
      expect(removed.ok && removed.value.tokens).toHaveLength(3);
      expect(await table.as('u1').move(move(T1, [[2, 1]]))).toStrictEqual({
        ok: false,
        error: 'stale_version',
      });
    });

    test('removing needs the game master and a token that is there', async () => {
      const table = start(make);
      expect(
        await table.as('u1').remove({ boardId: BOARD, tokenId: FOE, version: 7 }),
      ).toStrictEqual({ ok: false, error: 'board_not_found' });
      expect(
        await table
          .as('gm')
          .remove({ boardId: BOARD, tokenId: 'a0000000-0000-4000-8000-0000000000aa', version: 7 }),
      ).toStrictEqual({ ok: false, error: 'token_not_found' });
    });

    test('the game master hides a token from the players and shows it again', async () => {
      const table = start(make, { ...openMap(8, 8), fog: false });
      const seenByParty = async () => {
        const view = await table.as('u1').viewAs({ boardId: BOARD, viewer: 'party' });
        return view.ok && view.value.tokens.some((token) => token.id === FOE);
      };
      expect(await seenByParty()).toBe(true);
      const hidden = await table
        .as('gm')
        .patch({ boardId: BOARD, tokenId: FOE, version: 7, hidden: true });
      expect(hidden.ok && hidden.value.version).toBeGreaterThan(7);
      expect(await seenByParty()).toBe(false);
      const shown = await table.as('gm').patch({
        boardId: BOARD,
        tokenId: FOE,
        version: hidden.ok ? hidden.value.version : 0,
        hidden: false,
      });
      expect(shown.ok && shown.value.version).toBeGreaterThan(hidden.ok ? hidden.value.version : 0);
      expect(await seenByParty()).toBe(true);
    });

    test('a token that left the party and came back is given to its player again, who moves it', async () => {
      const table = start(make);
      const placed = await table
        .as('gm')
        .place(place({ side: 'party', ownerId: ANA, hidden: false }));
      if (!placed.ok) throw new Error('the token should be placed');
      const { tokenId } = placed.value;
      const away = await table
        .as('gm')
        .patch({ boardId: BOARD, tokenId, version: placed.value.version, side: 'foe' });
      if (!away.ok) throw new Error('the token should leave the party');
      const back = await table.as('gm').patch({
        boardId: BOARD,
        tokenId,
        version: away.value.version,
        side: 'party',
        ownerId: ANA,
      });
      if (!back.ok) throw new Error('the token should come back');
      expect(
        await table.as(ANA).move({
          boardId: BOARD,
          tokenId,
          path: [{ x: 3, y: 3 }],
          version: back.value.version,
        }),
      ).toMatchObject({ ok: true });
    });

    test('changing a token needs the game master, something to change and the version the board has', async () => {
      const table = start(make);
      const change = { boardId: BOARD, tokenId: FOE, version: 7, label: 'Gran orco' };
      expect(await table.as('u1').patch(change)).toStrictEqual({
        ok: false,
        error: 'board_not_found',
      });
      expect(
        await table.as('gm').patch({ boardId: BOARD, tokenId: FOE, version: 7 }),
      ).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
      expect(await table.as('gm').patch({ ...change, version: 6 })).toStrictEqual({
        ok: false,
        error: 'stale_version',
      });
      expect(
        await table.as('gm').patch({ ...change, tokenId: T2.replace('2', '9') }),
      ).toStrictEqual({
        ok: false,
        error: 'token_not_found',
      });
    });
  });
}
