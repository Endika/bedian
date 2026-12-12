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
