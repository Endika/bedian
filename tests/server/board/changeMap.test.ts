import { expect, test } from 'vitest';
import { edgeAt } from '../../../src/domain/board/doors';
import { withOpenDoors } from '../../../src/domain/board/doorsOnTheWay';
import { verticalIndex } from '../../../src/domain/board/edges';
import { createChangeMap } from '../../../src/server/board/changeMap';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { table, visionFor } from './boardFixtures';

const DOOR = { axis: 'vertical', index: verticalIndex(8, 2, 1) } as const;
const shut = () =>
  table(
    {},
    withEdge(openMap(8, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, { kind: 'door', state: 'locked' }),
  );
const opened = ({ board }: ReturnType<typeof shut>) => withOpenDoors(board.map, [DOOR]);

test('writes both maps and answers the version of the board then', async () => {
  const store = shut();
  expect(await createChangeMap(store, visionFor)(store.board, opened(store))).toStrictEqual({
    ok: true,
    version: 8,
  });
  const open = { kind: 'door', state: 'open' };
  expect(edgeAt(store.board.map, DOOR)).toStrictEqual(open);
  expect(store.shown && edgeAt(store.shown, DOOR)).toStrictEqual(open);
});

test('writes nothing on a board that moved on or whose rules are not known', async () => {
  const store = shut();
  const change = createChangeMap(store, visionFor);
  expect(await change({ ...store.board, version: 6 }, opened(store))).toStrictEqual({
    ok: false,
    error: 'stale_version',
  });
  expect(await change({ ...store.board, profileId: 'house' }, opened(store))).toStrictEqual({
    ok: false,
    error: 'unavailable',
  });
  expect(store.saves).toBe(0);
});
