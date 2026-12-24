import { describe, expect, test } from 'vitest';
import { createPlaceTravel, type DossierPlace } from '../../../src/server/ai/placeTravel';
import type { GoToMapReply } from '../../../src/server/board/goToMapHandler';
import type { TransferReply } from '../../../src/server/board/transferHandler';
import { board, boardToken } from '../board/boardFixtures';

const CAMPAIGN = board().campaignId;
const HERE = 'b0000000-0000-4000-8000-0000000000a1';
const THERE = 'b0000000-0000-4000-8000-0000000000a2';
const MAP = 'e0000000-0000-4000-8000-000000000001';
const PLACE = 'f0000000-0000-4000-8000-000000000001';
const CRYPT: DossierPlace = { name: 'La cripta', mapId: MAP, foes: [], people: [] };
const GUARDED: DossierPlace = { ...CRYPT, foes: [{ monsterId: 'skeleton', count: 3 }] };

const PREPARED = { hiddenFoes: 2, missingFoes: 1, people: 0, missingPeople: 0 };

type World = {
  places?: Record<string, DossierPlace>;
  went?: GoToMapReply;
  brought?: TransferReply;
  loaded?: boolean;
};

function setup(world: World = {}) {
  const asked: {
    goToMap: unknown[];
    transfer: unknown[];
    places: string[][];
    foes: unknown[];
    maps: unknown[];
  } = {
    goToMap: [],
    transfer: [],
    places: [],
    foes: [],
    maps: [],
  };
  const travel = createPlaceTravel({
    places: {
      find: async (campaignId, placeId) => {
        asked.places.push([campaignId, placeId]);
        return (world.places ?? { [PLACE]: CRYPT })[placeId] ?? null;
      },
    },
    boards: {
      load: async (boardId) =>
        world.loaded === false
          ? null
          : {
              ...board({
                id: boardId,
                tokens: [boardToken({ id: 'mara' }), boardToken({ id: 'odila' })],
              }),
              version: 9,
            },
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
    askForMap: async (...args) => {
      asked.maps.push(args);
    },
    prepare: async (...args) => {
      asked.foes.push(args);
      return PREPARED;
    },
  });
  return {
    asked,
    go: (placeId = PLACE, companions = ['mara']) =>
      travel('gm', CAMPAIGN, HERE, placeId, companions),
  };
}

describe('the foes of the place', () => {
  const places = { [PLACE]: GUARDED };

  test('are put on its new board once the party is there, and it says how many', async () => {
    const { asked, go } = setup({ places });
    expect(await go()).toStrictEqual({
      ok: true,
      boardId: THERE,
      created: true,
      moved: 3,
      prepared: PREPARED,
    });
    expect(asked.transfer).toHaveLength(1);
    expect(asked.foes).toStrictEqual([['gm', THERE, GUARDED]]);
  });

  test('are put there too when the party could not be brought', async () => {
    const { go } = setup({ places, brought: { ok: false, error: 'no_party' } });
    expect(await go()).toStrictEqual({
      ok: true,
      boardId: THERE,
      created: true,
      moved: 0,
      stayed: 'no_party',
      prepared: PREPARED,
    });
  });

  test('are put with the people, or the people alone when it has no foes', async () => {
    const visited = { ...CRYPT, people: [{ name: 'Odila Marrec' }] };
    const { asked, go } = setup({ places: { [PLACE]: visited } });
    expect(await go()).toMatchObject({ prepared: PREPARED });
    expect(asked.foes).toStrictEqual([['gm', THERE, visited]]);
  });

  test('are not put again on a board that was there already', async () => {
    const { asked, go } = setup({ places, went: { ok: true, boardId: THERE, created: false } });
    expect(await go()).toStrictEqual({ ok: true, boardId: THERE, created: false, moved: 3 });
    expect(asked.foes).toStrictEqual([]);
  });

  test('are not asked for when the place has none', async () => {
    const { asked, go } = setup();
    await go();
    expect(asked.foes).toStrictEqual([]);
  });
});

describe('going to a place of the dossier', () => {
  test('takes the table to the board of its map and brings the party along from where it is', async () => {
    const { asked, go } = setup();
    expect(await go()).toStrictEqual({ ok: true, boardId: THERE, created: true, moved: 3 });
    expect(asked.places).toStrictEqual([[CAMPAIGN, PLACE]]);
    expect(asked.goToMap).toStrictEqual([['gm', { campaignId: CAMPAIGN, mapId: MAP }]]);
    expect(asked.transfer).toStrictEqual([
      ['gm', { boardId: THERE, version: 9, fromBoardId: HERE, companionIds: ['mara'] }],
    ]);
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

  test('asks for the map of a place with none, and goes nowhere', async () => {
    const { asked, go } = setup({ places: { [PLACE]: { ...CRYPT, mapId: null } } });
    expect(await go()).toStrictEqual({ ok: false, error: 'place_has_no_map' });
    expect(asked.goToMap).toStrictEqual([]);
    expect(asked.maps).toStrictEqual([[CAMPAIGN, PLACE, ['mara']]]);
  });

  test('keeps with the request only who is on the board the party leaves', async () => {
    const { asked, go } = setup({ places: { [PLACE]: { ...CRYPT, mapId: null } } });
    await go(PLACE, ['odila', 'Marta']);
    expect(asked.maps).toStrictEqual([[CAMPAIGN, PLACE, ['odila']]]);
    const gone = setup({ places: { [PLACE]: { ...CRYPT, mapId: null } }, loaded: false });
    await gone.go();
    expect(gone.asked.maps).toStrictEqual([[CAMPAIGN, PLACE, []]]);
  });

  test('asks for another map when the one of the place is not in the library any more', async () => {
    const { asked, go } = setup({ went: { ok: false, error: 'map_not_found' } });
    expect(await go()).toStrictEqual({ ok: false, error: 'place_has_no_map' });
    expect(asked.maps).toStrictEqual([[CAMPAIGN, PLACE, ['mara']]]);
    expect(asked.transfer).toStrictEqual([]);
  });

  test('passes on why the use case would not go to the map', async () => {
    const { asked, go } = setup({ went: { ok: false, error: 'campaign_not_found' } });
    expect(await go()).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(asked.maps).toStrictEqual([]);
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
