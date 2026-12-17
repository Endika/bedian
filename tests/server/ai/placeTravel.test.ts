import { describe, expect, test } from 'vitest';
import { createPlaceTravel, type PlaceMap } from '../../../src/server/ai/placeTravel';
import type { GoToMapReply } from '../../../src/server/board/goToMapHandler';
import type { TransferReply } from '../../../src/server/board/transferHandler';
import { board } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const HERE = 'b0000000-0000-4000-8000-0000000000a1';
const THERE = 'b0000000-0000-4000-8000-0000000000a2';
const MAP = 'e0000000-0000-4000-8000-000000000001';
const PLACE = 'f0000000-0000-4000-8000-000000000001';

type World = {
  places?: Record<string, PlaceMap>;
  went?: GoToMapReply;
  brought?: TransferReply;
  loaded?: boolean;
};

function setup(world: World = {}) {
  const asked: { goToMap: unknown[]; transfer: unknown[]; places: string[][] } = {
    goToMap: [],
    transfer: [],
    places: [],
  };
  const travel = createPlaceTravel({
    places: {
      find: async (campaignId, placeId) => {
        asked.places.push([campaignId, placeId]);
        return (world.places ?? { [PLACE]: { mapId: MAP } })[placeId] ?? null;
      },
    },
    boards: {
      load: async (boardId) =>
        world.loaded === false ? null : { ...board({ id: boardId }), version: 9 },
    },
    goToMap: async (userId, body) => {
      asked.goToMap.push([userId, body]);
      return world.went ?? { ok: true, boardId: THERE, created: true };
    },
    transfer: async (userId, body) => {
      asked.transfer.push([userId, body]);
      return (
        world.brought ?? {
          ok: true,
          fromBoardId: HERE,
          moved: 3,
          elsewhere: 0,
          version: 10,
        }
      );
    },
  });
  return { asked, go: (placeId = PLACE) => travel('gm', CAMPAIGN, HERE, placeId) };
}

describe('going to a place of the dossier', () => {
  test('takes the table to the board of its map and brings the party along from where it is', async () => {
    const { asked, go } = setup();
    expect(await go()).toStrictEqual({ ok: true, boardId: THERE, created: true, moved: 3 });
    expect(asked.places).toStrictEqual([[CAMPAIGN, PLACE]]);
    expect(asked.goToMap).toStrictEqual([['gm', { campaignId: CAMPAIGN, mapId: MAP }]]);
    expect(asked.transfer).toStrictEqual([
      ['gm', { boardId: THERE, version: 9, fromBoardId: HERE }],
    ]);
  });

  test('says when the board was already there', async () => {
    const { go } = setup({ went: { ok: true, boardId: THERE, created: false } });
    expect(await go()).toMatchObject({ ok: true, created: false });
  });

  test('refuses a place the dossier does not have, and goes nowhere', async () => {
    const { asked, go } = setup();
    expect(await go('f0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'place_not_found',
    });
    expect(asked.goToMap).toStrictEqual([]);
    expect(asked.transfer).toStrictEqual([]);
  });

  test('refuses a place with no map, and goes nowhere', async () => {
    const { asked, go } = setup({ places: { [PLACE]: { mapId: null } } });
    expect(await go()).toStrictEqual({ ok: false, error: 'place_has_no_map' });
    expect(asked.goToMap).toStrictEqual([]);
  });

  test('passes on why the use case would not go to the map', async () => {
    const { asked, go } = setup({ went: { ok: false, error: 'campaign_not_found' } });
    expect(await go()).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(asked.transfer).toStrictEqual([]);
  });

  test('refuses to go to the board the party is on, and brings nobody', async () => {
    const { asked, go } = setup({ went: { ok: true, boardId: HERE, created: false } });
    expect(await go()).toStrictEqual({ ok: false, error: 'already_here' });
    expect(asked.transfer).toStrictEqual([]);
  });

  test('refuses when the board it went to is no longer there', async () => {
    const { asked, go } = setup({ loaded: false });
    expect(await go()).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(asked.transfer).toStrictEqual([]);
  });

  test('stays at the place, with nobody brought, when the party cannot be brought', async () => {
    const { go } = setup({ brought: { ok: false, error: 'no_party' } });
    expect(await go()).toStrictEqual({
      ok: true,
      boardId: THERE,
      created: true,
      moved: 0,
      stayed: 'no_party',
    });
  });
});
