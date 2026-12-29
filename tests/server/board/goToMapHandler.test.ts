import { describe, expect, test } from 'vitest';
import { createBoardMaker } from '../../../src/server/board/createHandler';
import { createGoToMapHandler } from '../../../src/server/board/goToMapHandler';
import { openMap } from '../../domain/board/moveFixtures';
import {
  createFakeActivator,
  createFakeBoardCreator,
  createFakeBoardSources,
  createFakeMapLibrary,
} from '../../fakes/fakeBoardCreator';
import { board, table, visionFor } from './boardFixtures';

const CAMPAIGN = board().campaignId;
const MAP = 'e0000000-0000-4000-8000-000000000001';
const OTHER_MAP = 'e0000000-0000-4000-8000-000000000002';

function setup() {
  const store = table();
  const activator = createFakeActivator();
  const creator = createFakeBoardCreator([CAMPAIGN, 'c0000000-0000-4000-8000-0000000000bb']);
  const library = createFakeMapLibrary();
  library.add('gm', MAP, openMap(8, 8), 'Cripta');
  library.add('gm', OTHER_MAP, openMap(6, 6), 'Puente');
  let n = 0;
  const handle = createGoToMapHandler({
    roles: store,
    sources: createFakeBoardSources(creator),
    make: createBoardMaker({
      boards: creator,
      roles: store,
      library,
      townsfolk: { ofMap: async () => [] },
      profiles: store,
      bestiary: store,
      visionFor,
      newId: () => `a2000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    }),
    activator,
  });
  return {
    activator,
    creator,
    handle,
    library,
    go: (user: string, mapId = MAP) => handle(user, { campaignId: CAMPAIGN, mapId }),
  };
}

describe('going to the map of a place', () => {
  test('makes the board from the map, named after it, and makes it the active one', async () => {
    const { activator, creator, go } = setup();
    const reply = await go('gm');
    expect(creator.made).toHaveLength(1);
    expect(creator.made[0]).toMatchObject({ name: 'Cripta', sourceMapId: MAP });
    expect(reply).toStrictEqual({ ok: true, boardId: creator.made[0]?.id, created: true });
    expect(activator.activations).toStrictEqual([creator.made[0]?.id]);
  });

  test('goes back to the board that is already there instead of making another', async () => {
    const { activator, creator, go } = setup();
    const first = await go('gm');
    const second = await go('gm');
    expect(creator.made).toHaveLength(1);
    expect(second).toStrictEqual({
      ok: true,
      boardId: first.ok && first.boardId,
      created: false,
    });
    expect(activator.activations).toHaveLength(2);
  });

  test('goes back even when the map can no longer be made into a board', async () => {
    const { go, library } = setup();
    const first = await go('gm');
    library.load = async () => null;
    expect(await go('gm')).toMatchObject({ ok: true, boardId: first.ok && first.boardId });
  });

  test('two people going at once for the first time end on the same board, made once', async () => {
    const { creator, go } = setup();
    const replies = await Promise.all([go('gm'), go('gm')]);
    expect(creator.made).toHaveLength(1);
    const boardId = creator.made[0]?.id;
    expect(replies).toStrictEqual([
      { ok: true, boardId, created: true },
      { ok: true, boardId, created: false },
    ]);
  });

  test('a player, or a stranger, is told the campaign is not there and nothing is made', async () => {
    const { activator, creator, go } = setup();
    for (const user of ['u1', 'stranger']) {
      expect(await go(user)).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    }
    expect(creator.made).toStrictEqual([]);
    expect(activator.activations).toStrictEqual([]);
  });

  test('a request that is not well formed is an invalid request and asks for nothing', async () => {
    const { creator, handle } = setup();
    expect(await handle('gm', { campaignId: CAMPAIGN })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(creator.made).toStrictEqual([]);
  });

  test.each([
    ['not_found', 'board_not_found'],
    ['unavailable', 'unavailable'],
  ] as const)('an activation that fails as %s is %s', async (failure, error) => {
    const { activator, go } = setup();
    activator.failNext(failure);
    expect(await go('gm')).toStrictEqual({ ok: false, error });
  });
});
