import { describe, expect, test } from 'vitest';
import { verticalIndex } from '../../../src/domain/board/edges';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoard } from '../../fakes/fakeBoard';
import { BOARD, board, T1 } from '../../server/board/boardFixtures';
import { describeBoardGateway } from './BoardGateway.contract';

describeBoardGateway('the in-memory fake', (initial) => {
  const fake = createFakeBoard(initial);
  return { as: fake.as, join: (user, role) => fake.store.setRole(user, role) };
});

describe('the in-memory fake', () => {
  test('says unknown when the board could not be written', async () => {
    const fake = createFakeBoard(board());
    fake.store.setRole('u1', 'player');
    fake.store.failNextWrite('unavailable');
    expect(
      await fake.as('u1').move({ boardId: BOARD, tokenId: T1, path: [{ x: 2, y: 1 }], version: 7 }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('says unknown when a door could not be written', async () => {
    const map = withEdge(
      openMap(8, 8),
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { kind: 'door', state: 'closed' },
    );
    const fake = createFakeBoard(board({}, map));
    fake.store.setRole('gm', 'gm');
    fake.store.failNextWrite('unavailable');
    expect(
      await fake.as('gm').door({
        boardId: BOARD,
        edge: { axis: 'vertical', index: verticalIndex(8, 2, 1) },
        action: 'open',
      }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

describe('the in-memory fake editing tokens', () => {
  function start() {
    const fake = createFakeBoard(board());
    fake.store.setRole('gm', 'gm');
    return fake;
  }
  const placeRequest = () =>
    ({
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
      },
    }) as const;

  test('says unknown when a token could not be written', async () => {
    const fake = start();
    fake.store.failNextWrite('unavailable');
    expect(await fake.as('gm').place(placeRequest())).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    fake.store.failNextWrite('unavailable');
    expect(await fake.as('gm').remove({ boardId: BOARD, tokenId: T1, version: 7 })).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    fake.store.failNextWrite('unavailable');
    expect(
      await fake
        .as('gm')
        .patch({ boardId: BOARD, tokenId: T1, version: 7, label: 'Aldara la Bella' }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('gives each token placed an id of its own', async () => {
    const fake = start();
    const first = await fake.as('gm').place(placeRequest());
    const second = await fake
      .as('gm')
      .place({ ...placeRequest(), version: 8, token: { ...placeRequest().token, x: 4 } });
    expect(first.ok && second.ok && first.value.tokenId !== second.value.tokenId).toBe(true);
  });
});

describe('the in-memory fake making boards', () => {
  const CAMPAIGN = board().campaignId;
  const MAP = 'e0000000-0000-4000-8000-000000000001';

  function start() {
    const fake = createFakeBoard(board());
    fake.store.setRole('gm', 'gm');
    fake.store.setRole('u1', 'player');
    fake.library.add('gm', MAP, openMap(8, 8));
    return fake;
  }

  test('the game master makes a board from their map and lists it', async () => {
    const fake = start();
    const created = await fake
      .as('gm')
      .create({ campaignId: CAMPAIGN, mapId: MAP, name: 'Sala del trono' });
    expect(created).toMatchObject({ ok: true, value: { version: 1 } });
    const listed = await fake.as('u1').listBoards(CAMPAIGN);
    expect(listed.ok && listed.value).toStrictEqual([
      {
        id: created.ok && created.value.boardId,
        name: 'Sala del trono',
        version: 1,
        createdAt: expect.any(String),
        active: false,
      },
    ]);
  });

  test('a player cannot make one, and a stranger lists none', async () => {
    const fake = start();
    expect(
      await fake.as('u1').create({ campaignId: CAMPAIGN, mapId: MAP, name: 'Sala' }),
    ).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(await fake.as('stranger').listBoards(CAMPAIGN)).toStrictEqual({ ok: true, value: [] });
  });

  test('says unknown when the board could not be stored', async () => {
    const fake = start();
    fake.creator.failNext('unavailable');
    expect(
      await fake.as('gm').create({ campaignId: CAMPAIGN, mapId: MAP, name: 'Sala' }),
    ).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

describe('the in-memory fake going to a map', () => {
  const CAMPAIGN = board().campaignId;
  const MAP = 'e0000000-0000-4000-8000-000000000001';

  function start() {
    const fake = createFakeBoard(board());
    fake.store.setRole('gm', 'gm');
    fake.store.setRole('u1', 'player');
    fake.library.add('gm', MAP, openMap(8, 8), 'Cripta');
    return fake;
  }

  test('the game master goes to the map: the board is made, then found, and made the active one', async () => {
    const fake = start();
    const first = await fake.as('gm').goToMap(CAMPAIGN, MAP);
    expect(first).toMatchObject({ ok: true, value: { created: true } });
    const second = await fake.as('gm').goToMap(CAMPAIGN, MAP);
    expect(second).toStrictEqual({
      ok: true,
      value: { boardId: first.ok && first.value.boardId, created: false },
    });
    expect(fake.creator.made.map((made) => made.name)).toStrictEqual(['Cripta']);
    expect(fake.goneTo.activations).toStrictEqual([
      fake.creator.made[0]?.id,
      fake.creator.made[0]?.id,
    ]);
  });

  test('a player is refused and the failure of the server is unknown', async () => {
    const fake = start();
    expect(await fake.as('u1').goToMap(CAMPAIGN, MAP)).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    fake.creator.failNext('unavailable');
    expect(await fake.as('gm').goToMap(CAMPAIGN, MAP)).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});
