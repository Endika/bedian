import { expect, test } from 'vitest';
import { createRoomsReader } from '../../../src/server/board/aiRooms';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board } from './boardFixtures';

const zone = (kind: 'area' | 'secret', name: string, cells: number[]) => ({
  id: name,
  kind,
  name,
  dc: null,
  skillId: null,
  cells,
});

test('reads the names of the rooms of the whole map and nothing of its secrets', async () => {
  const map = {
    ...openMap(8, 8),
    zones: [zone('secret', 'Nicho', [3]), zone('area', 'Nave', [0, 1])],
  };
  const read = createRoomsReader(createFakeBoardStore(board({}, map)));
  expect(await read(BOARD)).toStrictEqual([{ name: 'Nave', cells: [0, 1] }]);
});

test('knows no room of a board that is not there', async () => {
  expect(await createRoomsReader({ load: async () => null })(BOARD)).toStrictEqual([]);
});
