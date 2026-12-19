import { describe, expect, test } from 'vitest';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { verticalIndex } from '../../../src/domain/board/edges';
import { emptyFog, type FogMemory } from '../../../src/domain/board/fog/FogMemory';
import type { Light } from '../../../src/domain/board/GridMap';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createDoorHandler } from '../../../src/server/board/doorHandler';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { projectMapForPlayers } from '../../../src/server/board/playerView';
import { createViewHandler } from '../../../src/server/board/viewHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import {
  BOARD,
  boardToken,
  FOE,
  HIDDEN_FOE,
  T1,
  T2,
  table,
  visionFor,
  walledAcross,
} from './boardFixtures';

const ANA = 'd0000000-0000-4000-8000-000000000001';
const encode = { map: packMap, fog: encodeFog };

function setup(store = table()) {
  store.setRole(ANA, 'player');
  const handle = createViewHandler({ store, roles: store, seats: store, visionFor, encode });
  const view = (user: string, as: string = 'party', boardId: string = BOARD) =>
    handle(user, { boardId, as });
  return { store, view, handle };
}

const decodeMapLights = (map: unknown): string[] =>
  (map as { lights: { id: string }[] }).lights.map((light) => light.id);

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
      map: packMap({ ...projectMapForPlayers(secretMap()), lights: [] }),
      backgroundAssetId: null,
      fog: encodeFog(store.fog),
      tokens: [store.board.tokens[0], store.board.tokens[1], store.board.tokens[2]],
      viewers: [T1, T2],
    });
  });

  test('sends a player the townsfolk in sight and none that is out of sight, to a player or to the party', async () => {
    const store = table();
    const folk = (id: string, patch: Partial<ReturnType<typeof boardToken>>) =>
      boardToken({ id, side: 'ambient', ambientScript: 'guard', ownerId: null, ...patch });
    store.board.tokens.push(
      folk('c0000000-0000-4000-8000-000000000001', { visibleToParty: true, label: 'Cerca' }),
      folk('c0000000-0000-4000-8000-000000000002', { visibleToParty: false, label: 'Lejos' }),
      folk('c0000000-0000-4000-8000-000000000003', { ambientScript: null, label: 'Urna' }),
    );
    const { view } = setup(store);
    for (const as of ['party', ANA]) {
      const reply = await view('gm', as);
      expect(reply.ok && reply.tokens.map((token) => token.label)).toContain('Cerca');
      expect(reply.ok && reply.tokens.map((token) => token.label)).toContain('Urna');
      expect(JSON.stringify(reply)).not.toContain('Lejos');
      expect(JSON.stringify(reply)).not.toContain('c0000000-0000-4000-8000-000000000002');
    }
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

  test('hides which token is a copy from the party and from a player, and shows it to the game master as itself', async () => {
    const store = table();
    store.board.tokens.push(
      boardToken({
        id: 'c0000000-0000-4000-8000-000000000001',
        side: 'foe',
        ownerId: null,
        x: 5,
        y: 4,
        label: 'Orco',
        visibleToParty: true,
        copyOf: FOE,
      }),
    );
    const { view } = setup(store);
    for (const viewer of ['party', ANA]) {
      const reply = await view('gm', viewer);
      expect(JSON.stringify(reply)).not.toContain(`"copyOf":"`);
      expect(reply.ok && reply.tokens.filter((token) => token.label === 'Orco')).toHaveLength(2);
    }
    const whole = await view('gm', 'gm');
    expect(whole.ok && whole.tokens.find((token) => token.copyOf !== null)?.copyOf).toBe(FOE);
    store.setRole(ANA, 'player');
    expect(JSON.stringify(await view(ANA))).not.toContain(`"copyOf":"`);
  });

  describe('the bars of the tokens', () => {
    const own = { name: 'Fuerza', current: 4, max: 10, extra: 0, shown: false };
    const shown = { name: 'Magia', current: 1, max: 3, extra: 0, shown: true };
    const withBars = () => {
      const store = table();
      store.board.tokens[0] = boardToken({ id: T1, ownerId: ANA, bars: [own, shown, null] });
      return store;
    };
    const barsOf = (reply: Awaited<ReturnType<ReturnType<typeof setup>['view']>>) =>
      reply.ok ? reply.tokens.find((token) => token.id === T1)?.bars : undefined;

    test('are all of them for the player who carries the token', async () => {
      expect(barsOf(await setup(withBars()).view(ANA))).toEqual([own, shown, null]);
    });

    test('are only the shown ones for another player, and for the party the game master looks as', async () => {
      const store = withBars();
      store.setRole('u2', 'player');
      const { view } = setup(store);
      expect(barsOf(await view('u2'))).toEqual([null, shown, null]);
      expect(barsOf(await view('gm'))).toEqual([null, shown, null]);
    });

    test('are all of them when the game master looks as the player who carries the token, and as the game master', async () => {
      const { view } = setup(withBars());
      expect(barsOf(await view('gm', ANA))).toEqual([own, shown, null]);
      expect(barsOf(await view('gm', 'gm'))).toEqual([own, shown, null]);
    });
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

describe('the lights a player is sent', () => {
  const lamp = (id: string, x: number, y: number, tokenId: string | null = null): Light => ({
    id,
    x,
    y,
    brightFeet: 10,
    dimFeet: 10,
    color: '#ffffff',
    flicker: 'none',
    tokenId,
  });
  const lit = () => ({
    ...walledAcross(),
    lights: [lamp('seen', 4, 1), lamp('unseen', 4, 5), lamp('carried', 4, 1, T1)],
  });
  const exploredAround = (cells: [number, number][]) => {
    const fog = emptyFog(8, 8);
    const bits = Uint8Array.from(fog.bits);
    for (const [x, y] of cells) {
      const index = y * 8 + x;
      bits[index >> 3] = (bits[index >> 3] as number) | (1 << (index & 7));
    }
    return { ...fog, bits };
  };
  const lightsOf = async (as: string, explored: [number, number][]) => {
    const { store, view } = setup(table({}, lit()));
    store.fog = exploredAround(explored);
    const reply = await view('gm', as);
    return reply.ok ? decodeMapLights(reply.map) : null;
  };

  test('are those of what the party has explored, and no other', async () => {
    expect(await lightsOf('party', [[4, 1]])).toStrictEqual(['seen']);
    expect(await lightsOf('party', [[4, 5]])).toStrictEqual(['unseen']);
    expect(
      await lightsOf('party', [
        [4, 1],
        [4, 5],
      ]),
    ).toStrictEqual(['seen', 'unseen']);
  });

  test('are none while nothing is explored, and never one a token carries', async () => {
    expect(await lightsOf('party', [])).toStrictEqual([]);
    expect(
      await lightsOf('party', [
        [4, 1],
        [4, 5],
      ]),
    ).not.toContain('carried');
  });

  test('count a cell the light reaches, not only the cell it stands on', async () => {
    expect(await lightsOf('party', [[4, 0]])).toStrictEqual(['seen']);
  });

  test('do not count the ambient light of the map as the light of a lamp', async () => {
    const { store, view } = setup(table({}, { ...lit(), ambientLight: 'bright' }));
    store.fog = exploredAround([[0, 7]]);
    const reply = await view('gm');
    expect(reply.ok && decodeMapLights(reply.map)).toStrictEqual([]);
  });

  test('are all of them for the game master asking for the whole board', async () => {
    const { store, view } = setup(table({}, lit()));
    store.fog = exploredAround([]);
    const reply = await view('gm', 'gm');
    expect(reply.ok && decodeMapLights(reply.map)).toStrictEqual(['seen', 'unseen', 'carried']);
  });

  test('are served for a player as they are for the party', async () => {
    expect(await lightsOf(ANA, [[4, 1]])).toStrictEqual(['seen']);
  });

  test('cannot be worked out for a profile the server does not know', async () => {
    const store = table({ profileId: 'house' });
    store.setRole(ANA, 'player');
    const handle = createViewHandler({ store, roles: store, seats: store, visionFor, encode });
    expect(await handle('gm', { boardId: BOARD, as: 'party' })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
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
      viewers: [T1, T2],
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

describe('the viewers of the view', () => {
  test('leave the copies out, whoever asks, and are in order of id', async () => {
    const store = table();
    store.board.tokens = [
      boardToken({ id: 'z', side: 'party' }),
      boardToken({ id: 'twin', side: 'party', copyOf: 'z' }),
      boardToken({ id: 'a', side: 'party' }),
    ];
    const { view } = setup(store);
    for (const as of ['gm', 'party']) {
      const reply = await view('gm', as);
      expect(reply.ok && reply.viewers).toEqual(['a', 'z']);
    }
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

  test('a game master who holds a person seat can be looked from, as any player', async () => {
    const { view, store } = setup();
    const seated = 'd0000000-0000-4000-8000-0000000000aa';
    store.setRole(seated, 'gm');
    store.seat(seated);
    const reply = await view('gm', seated);
    expect(reply).toMatchObject({ ok: true, viewer: seated });
    expect(reply).toStrictEqual({ ...(await view('gm', ANA)), viewer: seated });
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

describe('a board that is not the active one', () => {
  test('is not there for a player, who is told nothing of it', async () => {
    const { view } = setup(table({ active: false }));
    expect(await view('u1')).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('the game master sees it as the party, as a player and as themselves', async () => {
    const { view } = setup(table({ active: false }));
    for (const as of ['party', 'gm', ANA]) {
      expect(await view('gm', as)).toMatchObject({ ok: true, viewer: as });
    }
  });
});
