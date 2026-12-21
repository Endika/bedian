import { describe, expect, test } from 'vitest';
import { packMap } from '../../../src/application/board/mapCodec';
import { isExplored } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { isZoneVisibleToPlayers } from '../../../src/domain/board/privacy';
import {
  type CreateHandlerDeps,
  createBoardMaker,
  createCreateHandler,
} from '../../../src/server/board/createHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardCreator, createFakeMapLibrary } from '../../fakes/fakeBoardCreator';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { board, visionFor } from './boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const MAP = 'e0000000-0000-4000-8000-000000000001';
const ASSET = 'f0000000-0000-4000-8000-000000000001';

const SECRET = { kind: 'secretDoor', state: 'locked' } as const;

/**
 * A map with a secret door, a zone, a foe with a light, a fixed light, a background, and Aldara of the
 * party with a light of her own and an owner from the library.
 */
function libraryMap(): GridMap {
  const map = withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, SECRET);
  return {
    ...map,
    background: { assetId: ASSET },
    zones: [{ id: 'z1', kind: 'trap', name: 'Foso', dc: 12, skillId: null, cells: [3, 4] }],
    tokens: [
      {
        id: 'k1',
        x: 5,
        y: 5,
        size: 1,
        category: 'medium',
        label: 'Orco',
        kind: 'monster',
        side: 'foe',
        hidden: true,
        monsterId: 'orc',
        ownerId: null,
      },
      {
        id: 'k2',
        x: 2,
        y: 5,
        size: 2,
        category: 'large',
        label: 'Aldara',
        kind: 'player',
        side: 'party',
        hidden: false,
        monsterId: null,
        ownerId: 'someone',
      },
    ],
    lights: [
      {
        id: 'l1',
        x: 0,
        y: 0,
        brightFeet: 20,
        dimFeet: 20,
        color: '#ffcc66',
        flicker: 'torch',
        tokenId: null,
      },
      {
        id: 'l2',
        x: 5,
        y: 5,
        brightFeet: 10,
        dimFeet: 10,
        color: '#ffffff',
        flicker: 'none',
        tokenId: 'k1',
      },
      {
        id: 'l3',
        x: 2,
        y: 5,
        brightFeet: 20,
        dimFeet: 20,
        color: '#ffffff',
        flicker: 'none',
        tokenId: 'k2',
      },
    ],
  };
}

const newId = (counter: { n: number }) => () =>
  `a3000000-0000-4000-8000-${String(++counter.n).padStart(12, '0')}`;
const id = (n: number) => `a3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function setup(deps: Partial<CreateHandlerDeps> = {}) {
  const roles = createFakeBoardStore(board());
  roles.setRole('gm', 'gm');
  roles.setRole('u1', 'player');
  const boards = createFakeBoardCreator([CAMPAIGN]);
  const library = createFakeMapLibrary();
  library.add('gm', MAP, libraryMap());
  const handle = createCreateHandler({
    boards,
    roles,
    library,
    profiles: roles,
    visionFor,
    newId: newId({ n: 0 }),
    ...deps,
  });
  const create = (user: string, extra: Record<string, unknown> = {}) =>
    handle(user, { campaignId: CAMPAIGN, mapId: MAP, name: ' Sala del trono ', ...extra });
  return { boards, library, create, handle };
}

describe('making a board from a map', () => {
  test('the game master gets the id and the version of a board with the trimmed name', async () => {
    const { boards, create } = setup();
    const reply = await create('gm');
    expect(reply).toMatchObject({ ok: true, version: 1 });
    expect(reply.ok && reply.boardId).toBe(boards.made[0]?.id);
    expect(boards.made).toHaveLength(1);
    expect(boards.made[0]).toMatchObject({ campaignId: CAMPAIGN, name: 'Sala del trono' });
  });

  test('the board remembers the map it was copied from', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.sourceMapId).toBe(MAP);
  });

  test('players are shown the map projection: secret doors as walls, no zones, no tokens', async () => {
    const { boards, create } = setup();
    await create('gm');
    const shown = boards.made[0]?.shown as GridMap;
    const wall = JSON.stringify([...shown.edges.horizontal, ...shown.edges.vertical]);
    expect(wall).not.toContain('secretDoor');
    expect(wall).toContain('"wall"');
    expect(shown.zones).toStrictEqual([]);
    expect(shown.tokens).toStrictEqual([]);
    expect(shown.lights).toStrictEqual([]);
    expect(shown.background).toStrictEqual({ assetId: ASSET });
    expect(shown.zones.every(isZoneVisibleToPlayers)).toBe(true);
  });

  test('both copies of the map keep hiding the grid of the map', async () => {
    const { boards, library, create } = setup();
    library.add('gm', MAP, { ...libraryMap(), gridShown: false });
    await create('gm');
    expect(boards.made[0]?.whole.gridShown).toBe(false);
    expect(boards.made[0]?.shown.gridShown).toBe(false);
  });

  test('both copies of a map that shows its grid show it', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.whole.gridShown).toBe(true);
    expect(boards.made[0]?.shown.gridShown).toBe(true);
  });

  test('both copies of the map keep hiding the walls of the map', async () => {
    const { boards, library, create } = setup();
    library.add('gm', MAP, { ...libraryMap(), wallsShown: false });
    await create('gm');
    expect(boards.made[0]?.whole.wallsShown).toBe(false);
    expect(boards.made[0]?.shown.wallsShown).toBe(false);
  });

  test('both copies of the map keep its diagonal walls', async () => {
    const { boards, library, create } = setup();
    const map = libraryMap();
    const diagonals = map.diagonals.map((_, index) => (index === 4 ? 'slash' : 'none'));
    library.add('gm', MAP, { ...map, diagonals });
    await create('gm');
    expect(boards.made[0]?.whole.diagonals).toStrictEqual(diagonals);
    expect(boards.made[0]?.shown.diagonals).toStrictEqual(diagonals);
  });

  test('both copies of the map keep its props', async () => {
    const { boards, library, create } = setup();
    const props = [{ id: 'p1', propId: 'sarcophagus', x: 1, y: 1, rotation: 0 as const }];
    library.add('gm', MAP, { ...libraryMap(), props });
    await create('gm');
    expect(boards.made[0]?.whole.props).toStrictEqual(props);
    expect(boards.made[0]?.shown.props).toStrictEqual(props);
  });

  test('a map without props makes boards without them', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.whole).not.toHaveProperty('props');
    expect(boards.made[0]?.shown).not.toHaveProperty('props');
  });

  test('both copies of a map that shows its walls show them', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.whole.wallsShown).toBe(true);
    expect(boards.made[0]?.shown.wallsShown).toBe(true);
  });

  test('the whole map keeps its secrets and the lights of its tokens, but holds no token itself', async () => {
    const { boards, create } = setup();
    await create('gm');
    const whole = boards.made[0]?.whole as GridMap;
    expect(JSON.stringify(whole.edges)).toContain('secretDoor');
    expect(whole.zones.map((zone) => zone.id)).toStrictEqual(['z1']);
    expect(whole.tokens).toStrictEqual([]);
    expect(whole.background).toStrictEqual({ assetId: ASSET });
    expect(packMap(whole).tokens).toStrictEqual([]);
  });

  test('every light goes on: a fixed one as it was, a carried one under the new id of its token', async () => {
    const { boards, create } = setup();
    await create('gm');
    const whole = boards.made[0]?.whole as GridMap;
    expect(whole.lights.map(({ id: light, tokenId }) => [light, tokenId])).toStrictEqual([
      ['l1', null],
      ['l2', id(1)],
      ['l3', id(2)],
    ]);
  });

  test('the tokens of the map become tokens of the board, with new ids and nobody to move them', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.tokens).toStrictEqual([
      {
        id: id(1),
        side: 'foe',
        ownerId: null,
        characterId: null,
        x: 5,
        y: 5,
        size: 1,
        category: 'medium',
        label: 'Orco',
        ambientScript: null,
        monsterId: 'orc',
        speedFeet: 30,
        darkvisionFeet: 0,
        copyOf: null,
        cover: null,
        light: null,
        visibleToParty: true,
        hidden: true,
        hpCurrent: null,
        hpMax: null,
        hpState: null,
        bars: [null, null, null],
        borderColor: null,
        noticeDc: null,
        conditions: [],
        exhaustion: 0,
        deathSaves: { successes: 0, failures: 0, stable: false },
        portraitAssetId: null,
        defaultPortrait: null,
      },
      {
        id: id(2),
        side: 'party',
        ownerId: null,
        characterId: null,
        x: 2,
        y: 5,
        size: 2,
        category: 'large',
        label: 'Aldara',
        ambientScript: null,
        monsterId: null,
        speedFeet: 30,
        darkvisionFeet: 0,
        copyOf: null,
        cover: null,
        light: null,
        visibleToParty: false,
        hidden: false,
        hpCurrent: null,
        hpMax: null,
        hpState: null,
        bars: [null, null, null],
        borderColor: null,
        noticeDc: null,
        conditions: [],
        exhaustion: 0,
        deathSaves: { successes: 0, failures: 0, stable: false },
        portraitAssetId: null,
        defaultPortrait: null,
      },
    ]);
  });

  test.each([
    ['a slug the database accepts', 'giant-spider', 'giant-spider'],
    ['an id the database would refuse', 'Giant Spider', null],
    ['an id that is too long', 'a'.repeat(61), null],
  ])('a token of the map made from %s remembers %j as %j', async (_, monsterId, kept) => {
    const { boards, library, create } = setup();
    const map = libraryMap();
    library.add('gm', MAP, {
      ...map,
      tokens: map.tokens.map((token) => ({ ...token, monsterId })),
    });
    await create('gm');
    expect(boards.made[0]?.tokens.map((token) => token.monsterId)).toStrictEqual([kept, kept]);
  });

  test('a token of the party that is hidden in the library comes as seen, as players always see the party', async () => {
    const { boards, library, create } = setup();
    const map = libraryMap();
    library.add('gm', MAP, {
      ...map,
      tokens: map.tokens.map((token) => ({ ...token, hidden: true })),
    });
    await create('gm');
    expect(boards.made[0]?.tokens.map((token) => [token.side, token.hidden])).toStrictEqual([
      ['foe', true],
      ['party', false],
    ]);
  });

  test('the party sees from the start what its tokens see: the cells in their sight and the foes among them', async () => {
    const { boards, create } = setup();
    await create('gm');
    const { explored, tokens } = boards.made[0] as (typeof boards.made)[number];
    expect(tokens.map((token) => token.visibleToParty)).toStrictEqual([true, false]);
    expect(explored.width).toBe(8);
    expect(explored.height).toBe(8);
    expect(explored.bits.some((byte) => byte !== 0)).toBe(true);
    expect(isExplored(explored, 5 * 8 + 5)).toBe(true);
    expect(isExplored(explored, 7)).toBe(true);
  });

  test('a map without party tokens has seen nothing: no foe is seen and no cell explored', async () => {
    const { boards, library, create } = setup();
    const map = libraryMap();
    library.add('gm', MAP, { ...map, tokens: map.tokens.filter((token) => token.side === 'foe') });
    await create('gm');
    const { explored, tokens } = boards.made[0] as (typeof boards.made)[number];
    expect(tokens.map((token) => token.visibleToParty)).toStrictEqual([false]);
    expect(explored.bits.every((byte) => byte === 0)).toBe(true);
  });

  test('a map with no tokens makes a board with none', async () => {
    const { boards, library, create } = setup();
    library.add('gm', MAP, openMap(8, 8));
    expect(await create('gm')).toMatchObject({ ok: true });
    expect(boards.made[0]?.tokens).toStrictEqual([]);
  });

  test('a map with more tokens than a board holds is refused, and nothing is made', async () => {
    const { boards, library, create } = setup();
    const crowd = Array.from({ length: 301 }, (_, n) => ({
      ...(libraryMap().tokens[0] as GridMap['tokens'][number]),
      id: `k${n}`,
    }));
    library.add('gm', MAP, { ...openMap(8, 8), tokens: crowd });
    expect(await create('gm')).toStrictEqual({ ok: false, error: 'map_too_crowded' });
    expect(boards.made).toStrictEqual([]);
  });

  test('a map with exactly as many tokens as a board holds is taken', async () => {
    const { boards, library, create } = setup();
    const crowd = Array.from({ length: 300 }, (_, n) => ({
      ...(libraryMap().tokens[0] as GridMap['tokens'][number]),
      id: `k${n}`,
    }));
    library.add('gm', MAP, { ...openMap(8, 8), tokens: crowd });
    expect(await create('gm')).toMatchObject({ ok: true });
    expect(boards.made[0]?.tokens).toHaveLength(300);
  });

  test('a campaign whose profile is unknown to the server, or that has none, is unavailable', async () => {
    const unknown = setup({ visionFor: () => null });
    expect(await unknown.create('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
    const none = setup({
      profiles: { profileOf: async () => null },
      visionFor: () => visionFor('srd-5.2'),
    });
    expect(await none.create('gm')).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(unknown.boards.made).toStrictEqual([]);
    expect(none.boards.made).toStrictEqual([]);
  });

  test('a map with no background makes a board with none', async () => {
    const { boards, library, create } = setup();
    library.add('gm', MAP, { ...libraryMap(), background: null });
    await create('gm');
    expect(boards.made[0]?.whole.background).toBeNull();
  });

  test('is a copy: what is made does not change with the library', async () => {
    const { boards, library, create } = setup();
    await create('gm');
    library.add('gm', MAP, openMap(8, 8));
    expect(boards.made[0]?.whole.zones).toHaveLength(1);
  });

  test('a player of the campaign, or a stranger, is told the campaign is not there', async () => {
    const { boards, create } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await create(user)).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    }
    expect(boards.made).toStrictEqual([]);
  });

  test('a campaign the person is not in is just as missing', async () => {
    const { create } = setup();
    expect(
      await create('gm', { campaignId: 'c0000000-0000-4000-8000-0000000000aa' }),
    ).toStrictEqual({ ok: false, error: 'campaign_not_found' });
  });

  test('a map that is not in their own library is not found, even if it is in someone else', async () => {
    const { boards, library, create } = setup();
    library.add('someone', 'e0000000-0000-4000-8000-0000000000bb', openMap(8, 8));
    expect(await create('gm', { mapId: 'e0000000-0000-4000-8000-0000000000bb' })).toStrictEqual({
      ok: false,
      error: 'map_not_found',
    });
    expect(boards.made).toStrictEqual([]);
  });

  test('a request that is not well formed is an invalid request and asks for nothing', async () => {
    const { boards, handle } = setup();
    expect(await handle('gm', { campaignId: CAMPAIGN, mapId: MAP, name: ' ' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await handle('gm', null)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(boards.made).toStrictEqual([]);
  });

  test.each([
    ['limit', 'too_many_boards'],
    ['not_found', 'campaign_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('a store that fails with %s answers %s', async (failure, error) => {
    const { boards, create } = setup();
    boards.failNext(failure);
    expect(await create('gm')).toStrictEqual({ ok: false, error });
  });

  test('a campaign with twenty boards cannot have another', async () => {
    const { create } = setup();
    for (let i = 0; i < 20; i += 1) expect(await create('gm')).toMatchObject({ ok: true });
    expect(await create('gm')).toStrictEqual({ ok: false, error: 'too_many_boards' });
  });
});

describe('making a board named after its map', () => {
  test.each([
    ['the name of the map', 'Cripta', 'Cripta'],
    ['no more than sixty characters of it', 'ñ'.repeat(70), 'ñ'.repeat(60)],
    ['a plain name when nothing of it is fit', '   ', 'Tablero'],
  ])('with no name given the board takes %s', async (_, mapName, expected) => {
    const boards = createFakeBoardCreator([CAMPAIGN]);
    const library = createFakeMapLibrary();
    library.add('gm', MAP, openMap(8, 8), mapName);
    const roles = createFakeBoardStore(board());
    await createBoardMaker({
      boards,
      roles,
      library,
      profiles: roles,
      visionFor,
      newId: newId({ n: 0 }),
    })('gm', { campaignId: CAMPAIGN, mapId: MAP, name: null });
    expect(boards.made[0]?.name).toBe(expected);
  });

  test('a name that is given wins over the one of the map', async () => {
    const boards = createFakeBoardCreator([CAMPAIGN]);
    const library = createFakeMapLibrary();
    library.add('gm', MAP, openMap(8, 8), 'Cripta');
    const roles = createFakeBoardStore(board());
    await createBoardMaker({
      boards,
      roles,
      library,
      profiles: roles,
      visionFor,
      newId: newId({ n: 0 }),
    })('gm', { campaignId: CAMPAIGN, mapId: MAP, name: 'Otra' });
    expect(boards.made[0]?.name).toBe('Otra');
  });
});
