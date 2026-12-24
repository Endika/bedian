import { expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { createArrivals } from '../../../src/server/ai/arrivals';
import { openMap } from '../../domain/board/moveFixtures';
import { board, boardToken } from '../board/boardFixtures';

const hero = boardToken({ id: 'hero', side: 'party', ownerId: 'ana', x: 8, y: 4 });
const foe = boardToken({ id: 'foe', side: 'foe', ownerId: null, x: 0, y: 4 });

function sideWith(holding: string[], tokens: BoardToken[]) {
  const asked: string[][] = [];
  const loaded: string[] = [];
  const arrivals = createArrivals(
    {
      holdingParty: async (...args) => {
        asked.push(args);
        return holding;
      },
    },
    {
      load: async (id) => {
        loaded.push(id);
        return id === 'gone' ? null : board({ map: openMap(9, 9), tokens });
      },
    },
  );
  return { side: () => arrivals.sideFor('c1'), asked, loaded };
}

test('the party comes in by the side that faces the one it stands by on the board touched last', async () => {
  const { side, asked, loaded } = sideWith(['b2', 'b1'], [foe, hero]);
  expect(await side()).toBe('left');
  expect(asked).toStrictEqual([['c1', '00000000-0000-0000-0000-000000000000']]);
  expect(loaded).toStrictEqual(['b2']);
});

test('no side is known without a board, without the board it says, or without a party on it', async () => {
  const nowhere = sideWith([], [hero]);
  expect(await nowhere.side()).toBeNull();
  expect(nowhere.loaded).toStrictEqual([]);
  expect(await sideWith(['gone'], [hero]).side()).toBeNull();
  expect(await sideWith(['b1'], [foe]).side()).toBeNull();
});
