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
