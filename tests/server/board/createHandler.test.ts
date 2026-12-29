import { describe, expect, test } from 'vitest';
import { packMap } from '../../../src/application/board/mapCodec';
import { MAX_BOARD_TOKENS } from '../../../src/domain/board/BoardToken';
import { isExplored } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { isZoneVisibleToPlayers } from '../../../src/domain/board/privacy';
import {
  type CreateHandlerDeps,
  createBoardMaker,
  createCreateHandler,
} from '../../../src/server/board/createHandler';
import { MAREA, neighbour, ODO, personId, TOWN } from '../../domain/ambient/townFixtures';
import { openMap, pawn, withEdge } from '../../domain/board/moveFixtures';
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
  roles.averages.set('orc', 15);
  roles.setRole('gm', 'gm');
  roles.setRole('u1', 'player');
  const boards = createFakeBoardCreator([CAMPAIGN]);
  const library = createFakeMapLibrary();
  library.add('gm', MAP, libraryMap());
  const handle = createCreateHandler({
    boards,
    roles,
    library,
    townsfolk: { ofMap: async () => [] },
    profiles: roles,
    bestiary: roles,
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

  test('a map the campaign already has on the table is that same board, as it was left', async () => {
    const { boards, create } = setup();
    await create('gm');
    const boardId = boards.made[0]?.id;
    expect(await create('gm', { name: 'Otra' })).toMatchObject({ ok: true, boardId, reused: true });
    expect(boards.made).toMatchObject([{ name: 'Sala del trono' }]);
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

  test('a map without props makes boards without them', async () => {
    const { boards, create } = setup();
    await create('gm');
    expect(boards.made[0]?.whole).not.toHaveProperty('props');
    expect(boards.made[0]?.shown).not.toHaveProperty('props');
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

  test('the tokens of the map become tokens of the board, with new ids, the hit points of their creature and nobody to move them', async () => {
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
        hpCurrent: 15,
        hpMax: 15,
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

  test('a campaign with twenty boards cannot have another', async () => {
    const { library, create } = setup();
    const another = (n: number) => {
      const mapId = `e1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
      library.add('gm', mapId, libraryMap());
      return create('gm', { mapId });
    };
    for (let n = 0; n < 20; n += 1) expect(await another(n)).toMatchObject({ ok: true });
    expect(await another(20)).toStrictEqual({ ok: false, error: 'too_many_boards' });
  });
});

describe('the people of the places the map shows', () => {
  test('stand on the board, after its pieces, for all to see', async () => {
    const asked: string[][] = [];
    const townsfolk = {
      ofMap: async (...of: [string, string]) => {
        asked.push(of);
        return [TOWN, { people: [neighbour(3)], talks: [] }];
      },
    };
    const { boards, create } = setup({ townsfolk });
    await create('gm');
    expect(asked).toStrictEqual([[CAMPAIGN, MAP]]);
    const pieces = libraryMap().tokens.length;
    const people = boards.made[0]?.tokens.slice(pieces) ?? [];
    expect(people.map(({ label, ambientScript }) => [label, ambientScript])).toStrictEqual([
      ['Marea', MAREA.id],
      ['Odo', ODO.id],
      ['Vecino 3', personId(3)],
    ]);
    for (const token of people) {
      expect(token).toMatchObject({
        side: 'ambient',
        size: 1,
        category: 'medium',
        hidden: false,
        speedFeet: 30,
        ownerId: null,
      });
    }
    expect(new Set(boards.made[0]?.tokens.map(({ id }) => id)).size).toBe(pieces + 3);
  });

  test('stay out when the board has no room for more pieces', async () => {
    const library = createFakeMapLibrary();
    const crowd = Array.from({ length: MAX_BOARD_TOKENS - 1 }, (_, index) =>
      pawn(`k${index}`, index % 20, Math.floor(index / 20)),
    );
    library.add('gm', MAP, openMap(20, 20, crowd));
    const { boards, create } = setup({ library, townsfolk: { ofMap: async () => [TOWN] } });
    await create('gm');
    expect(boards.made[0]?.tokens).toHaveLength(MAX_BOARD_TOKENS);
    expect(boards.made[0]?.tokens.at(-1)?.label).toBe('Marea');
  });
});

describe('making a board named after its map', () => {
  test.each([['no more than sixty characters of it', 'ñ'.repeat(70), 'ñ'.repeat(60)]])(
    'with no name given the board takes %s',
    async (_, mapName, expected) => {
      const boards = createFakeBoardCreator([CAMPAIGN]);
      const library = createFakeMapLibrary();
      library.add('gm', MAP, openMap(8, 8), mapName);
      const roles = createFakeBoardStore(board());
      await createBoardMaker({
        boards,
        roles,
        library,
        townsfolk: { ofMap: async () => [] },
        profiles: roles,
        bestiary: roles,
        visionFor,
        newId: newId({ n: 0 }),
      })('gm', { campaignId: CAMPAIGN, mapId: MAP, name: null });
      expect(boards.made[0]?.name).toBe(expected);
    },
  );
});
