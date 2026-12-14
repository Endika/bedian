import { describe, expect, test } from 'vitest';
import { packMap } from '../../../src/application/board/mapCodec';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { isZoneVisibleToPlayers } from '../../../src/domain/board/privacy';
import { createCreateHandler } from '../../../src/server/board/createHandler';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardCreator, createFakeMapLibrary } from '../../fakes/fakeBoardCreator';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { board } from './boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const MAP = 'e0000000-0000-4000-8000-000000000001';
const ASSET = 'f0000000-0000-4000-8000-000000000001';

const SECRET = { kind: 'secretDoor', state: 'locked' } as const;

/** A map with a secret door, a zone, a token with its light, a fixed light and a background. */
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
        monsterId: null,
        ownerId: null,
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
    ],
  };
}

function setup() {
  const roles = createFakeBoardStore(board());
  roles.setRole('gm', 'gm');
  roles.setRole('u1', 'player');
  const boards = createFakeBoardCreator([CAMPAIGN]);
  const library = createFakeMapLibrary();
  library.add('gm', MAP, libraryMap());
  const handle = createCreateHandler({ boards, roles, library });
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

  test('players are shown the map projection: secret doors as walls, no zones, no tokens', async () => {
    const { boards, create } = setup();
    await create('gm');
    const shown = boards.made[0]?.shown as GridMap;
    const wall = JSON.stringify([...shown.edges.horizontal, ...shown.edges.vertical]);
    expect(wall).not.toContain('secretDoor');
    expect(wall).toContain('"wall"');
    expect(shown.zones).toStrictEqual([]);
    expect(shown.tokens).toStrictEqual([]);
    expect(shown.lights.map((light) => light.id)).toStrictEqual(['l1']);
    expect(shown.background).toStrictEqual({ assetId: ASSET });
    expect(shown.zones.every(isZoneVisibleToPlayers)).toBe(true);
  });

  test('the whole map keeps its secrets but has no tokens, nor the lights they carried', async () => {
    const { boards, create } = setup();
    await create('gm');
    const whole = boards.made[0]?.whole as GridMap;
    expect(JSON.stringify(whole.edges)).toContain('secretDoor');
    expect(whole.zones.map((zone) => zone.id)).toStrictEqual(['z1']);
    expect(whole.tokens).toStrictEqual([]);
    expect(whole.lights.map((light) => light.id)).toStrictEqual(['l1']);
    expect(whole.background).toStrictEqual({ assetId: ASSET });
    expect(packMap(whole).tokens).toStrictEqual([]);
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
