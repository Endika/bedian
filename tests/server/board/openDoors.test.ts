import { expect, test } from 'vitest';
import { edgeAt } from '../../../src/domain/board/doors';
import { verticalIndex } from '../../../src/domain/board/edges';
import { createOpenDoors } from '../../../src/server/board/openDoors';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { table, visionFor } from './boardFixtures';

const DOOR = { axis: 'vertical', index: verticalIndex(8, 2, 1) } as const;
const shut = () =>
  table(
    {},
    withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state: 'locked' }),
  );

test('opens the doors in both maps and answers the version of the board then', async () => {
  const store = shut();
  expect(await createOpenDoors(store, visionFor)(store.board, [DOOR])).toStrictEqual({
    ok: true,
    version: 8,
  });
  const open = { kind: 'door', state: 'open' };
  expect(edgeAt(store.board.map, DOOR)).toStrictEqual(open);
  expect(store.shown && edgeAt(store.shown, DOOR)).toStrictEqual(open);
});

test('writes nothing on a board that moved on or whose rules are not known', async () => {
  const store = shut();
  const open = createOpenDoors(store, visionFor);
  expect(await open({ ...store.board, version: 6 }, [DOOR])).toStrictEqual({
    ok: false,
    error: 'stale_version',
  });
  expect(await open({ ...store.board, profileId: 'house' }, [DOOR])).toStrictEqual({
    ok: false,
    error: 'unavailable',
  });
  expect(store.saves).toBe(0);
});
