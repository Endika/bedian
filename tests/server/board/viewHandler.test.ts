import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { verticalIndex } from '../../../src/domain/board/edges';
import { emptyFog, type FogMemory } from '../../../src/domain/board/fog/FogMemory';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createDoorHandler } from '../../../src/server/board/doorHandler';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { projectMapForPlayers } from '../../../src/server/board/playerView';
import { createViewHandler } from '../../../src/server/board/viewHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { BOARD, HIDDEN_FOE, T1, T2, table, visionFor } from './boardFixtures';

const ANA = 'd0000000-0000-4000-8000-000000000001';
const encode = { map: packMap, fog: encodeFog };

function setup(store = table()) {
  store.setRole(ANA, 'player');
  const handle = createViewHandler({ store, roles: store, encode });
  const view = (user: string, as: string = 'party', boardId: string = BOARD) =>
    handle(user, { boardId, as });
  return { store, view, handle };
}

const secretMap = () =>
  withEdge(
    { ...openMap(8, 8), fog: true },
    { x: 3, y: 3 },
    { x: 4, y: 3 },
    { kind: 'secretDoor', state: 'closed' },
  );

describe('the view of the game master', () => {
  test('is what a player is sent: the map for players, the party fog and the tokens they are shown', async () => {
    const { store, view } = setup(table({}, secretMap()));
    store.fog = { ...emptyFog(8, 8), bits: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8) } as FogMemory;
    const reply = await view('gm');
    expect(reply).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      map: packMap(projectMapForPlayers(secretMap())),
      backgroundAssetId: null,
      fog: encodeFog(store.fog),
      tokens: [store.board.tokens[0], store.board.tokens[1], store.board.tokens[2]],
    });
  });

  test('holds the secret door as a wall and none of what is secret', async () => {
    const { view } = setup(table({}, secretMap()));
    const reply = await view('gm');
    const edges = reply.ok ? JSON.stringify(reply) : '';
    expect(edges).not.toContain('secretDoor');
    expect(reply.ok && reply.tokens.map((token) => token.id)).not.toContain(HIDDEN_FOE);
  });

  test('is the same for a player of the campaign as for the party, with the player as viewer', async () => {
    const { view } = setup();
    const party = await view('gm');
    const ana = await view('gm', ANA);
    expect(ana).toStrictEqual({ ...party, viewer: ANA });
  });

  test('answers the background of the board', async () => {
    const map = { ...openMap(8, 8), fog: false, background: { assetId: 'asset-1' } };
    const reply = await setup(table({}, map)).view('gm');
    expect(reply.ok && reply.backgroundAssetId).toBe('asset-1');
  });

  test('is the version of the board', async () => {
    const reply = await setup(table({ version: 12 })).view('gm');
    expect(reply.ok && reply.version).toBe(12);
  });

  test('reads the fog of a board of that size', async () => {
    const asked: unknown[] = [];
    const store = table();
    const original = store.loadFog;
    store.loadFog = async (...args) => {
      asked.push(args);
      return original(...args);
    };
    await setup(store).view('gm');
    expect(asked).toStrictEqual([[BOARD, 8, 8]]);
  });
});

describe('the whole view of the game master', () => {
  test('is the whole map, every token and the party fog', async () => {
    const { store, view } = setup(table({}, secretMap()));
    store.fog = { ...emptyFog(8, 8), bits: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8) } as FogMemory;
    expect(await view('gm', 'gm')).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'gm',
      map: packMap(secretMap()),
      backgroundAssetId: null,
      fog: encodeFog(store.fog),
      tokens: store.board.tokens,
    });
  });

  test('holds the secret door and the hidden foe', async () => {
    const { view } = setup(table({}, secretMap()));
    const reply = await view('gm', 'gm');
    expect(reply.ok && reply.map).not.toStrictEqual(packMap(projectMapForPlayers(secretMap())));
    expect(reply.ok && reply.tokens.map((token) => token.id)).toContain(HIDDEN_FOE);
  });

  test('is refused to a player as a board they cannot see', async () => {
    const { view } = setup();
    expect(await view(ANA, 'gm')).toStrictEqual({ ok: false, error: 'board_not_found' });
  });
});

describe('who may ask', () => {
  test('a player of the campaign is answered as the party, like the game master', async () => {
    const { view } = setup();
    expect(await view('u1')).toStrictEqual(await view('gm'));
  });

  test.each([
    ['a player asking as another player', 'u1', ANA],
    ['a player asking as themselves', ANA, ANA],
    ['someone who is not in the campaign', 'stranger', 'party'],
    ['someone who is not in the campaign asking as a player', 'stranger', ANA],
  ])('%s gets the answer for a board they cannot see', async (_, user, as) => {
    const { view } = setup();
    expect(await view(user, as)).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('a board that is not there is the same answer', async () => {
    const { view } = setup();
    expect(await view('gm', 'party', 'b0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
  });

  test('a person who is not in the campaign gets player_not_found, as does a game master as target', async () => {
    const { view, store } = setup();
    const missing = { ok: false, error: 'player_not_found' };
    expect(await view('gm', 'a0000000-0000-4000-8000-0000000000ee')).toStrictEqual(missing);
    store.setRole('d0000000-0000-4000-8000-0000000000aa', 'gm');
    expect(await view('gm', 'd0000000-0000-4000-8000-0000000000aa')).toStrictEqual(missing);
  });

  test('a body that is not a view is invalid', async () => {
    const { handle } = setup();
    for (const body of [null, {}, { boardId: BOARD }, { boardId: BOARD, as: 'x' }]) {
      expect(await handle('gm', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    }
  });
});

describe('the view', () => {
  test('writes nothing', async () => {
    const { store, view } = setup();
    const before = { board: structuredClone(store.board), fog: encodeFog(store.fog) };
    await view('gm');
    await view('gm', ANA);
    expect(store.board).toStrictEqual(before.board);
    expect(encodeFog(store.fog)).toBe(before.fog);
    expect(store.saves).toBe(0);
    expect(store.moves).toStrictEqual([]);
  });

  test('is what that player receives after a move: same tokens, same fog', async () => {
    const torch = {
      id: 'torch',
      x: 1,
      y: 1,
      brightFeet: 10,
      dimFeet: 0,
      color: '#ffcc66',
      flicker: 'none',
      tokenId: T1,
    } as const;
    const store = table({}, { ...openMap(8, 8), fog: true, lights: [torch] });
    const move = createMoveHandler({
      store,
      roles: store,
      movementFor: (profile) => (profile === 'srd-5.2' ? srdMovement : null),
      visionFor,
    });
    const moved = await move('u1', {
      boardId: BOARD,
      tokenId: T1,
      path: [{ x: 2, y: 1 }],
      version: 7,
    });
    const { view } = setup(store);
    const reply = await view('gm', ANA);
    if (!moved.ok || !reply.ok) throw new Error('the move and the view should both be answered');
    expect(reply.tokens).toStrictEqual(moved.tokens);
    expect(reply.tokens.map((token) => token.id)).toStrictEqual([T1, T2]);
    expect(reply.version).toBe(moved.version);
    expect(reply.fog).toBe(encodeFog(store.fog));
    expect(store.fog.bits.some((byte) => byte !== 0)).toBe(true);
  });

  test('is what that player receives after a door: the saved map for players', async () => {
    const map = withEdge(
      { ...openMap(8, 8), fog: true },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { kind: 'door', state: 'closed' },
    );
    const store = table({}, map);
    const door = createDoorHandler({ store, roles: store, visionFor });
    const worked = await door('u1', {
      boardId: BOARD,
      edge: { axis: 'vertical', index: verticalIndex(8, 2, 1) },
      action: 'open',
    });
    expect(worked.ok).toBe(true);
    const reply = await setup(store).view('gm');
    expect(reply.ok && reply.map).toStrictEqual(
      packMap(store.shown as NonNullable<typeof store.shown>),
    );
    expect(reply.ok && reply.fog).toBe(encodeFog(store.fog));
  });
});
