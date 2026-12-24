import { describe, expect, test } from 'vitest';
import { createPlaceManyHandler } from '../../../src/server/board/placeManyHandler';
import { createFoePreparer } from '../../../src/server/board/prepareFoes';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, table, visionFor } from './boardFixtures';

const SKELETON = { id: 'skeleton', name: 'Esqueleto', sizes: ['medium'] as const };

function setup(store = table({ tokens: [] })) {
  let next = 0;
  const profiles: string[] = [];
  const puts: unknown[] = [];
  const placeMany = createPlaceManyHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    visionFor,
    ambientScripts: new Set(),
    newId: () => `a9000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
  });
  const prepare = createFoePreparer({
    boards: store,
    creaturesOf: async (profileId) => {
      profiles.push(profileId);
      return [SKELETON];
    },
    placeMany: (userId, body) => {
      puts.push(body);
      return placeMany(userId, body);
    },
  });
  const put = (foes: { monsterId: string; count: number }[], user = 'gm', boardId = BOARD) =>
    prepare(user, boardId, { name: 'El osario', foes });
  return { store, profiles, puts, put };
}

describe('the foes of a place on its board', () => {
  test('stand hidden on it, each with its creature, by the bestiary of its profile', async () => {
    const { store, profiles, put } = setup();
    expect(await put([{ monsterId: 'skeleton', count: 2 }])).toStrictEqual({
      placed: 2,
      missing: 0,
    });
    expect(profiles).toStrictEqual(['srd-5.2']);
    expect(
      store.board.tokens.map(({ label, side, monsterId, hidden }) => ({
        label,
        side,
        monsterId,
        hidden,
      })),
    ).toStrictEqual(
      ['Esqueleto 1', 'Esqueleto 2'].map((label) => ({
        label,
        side: 'foe',
        monsterId: 'skeleton',
        hidden: true,
      })),
    );
  });

  test('that the bestiary lacks or that have no room are counted as missing', async () => {
    const { store, put } = setup(table({ tokens: [] }, { ...openMap(2, 1), fog: false }));
    expect(
      await put([
        { monsterId: 'skeleton', count: 3 },
        { monsterId: 'no-such', count: 2 },
      ]),
    ).toStrictEqual({ placed: 2, missing: 3 });
    expect(store.board.tokens).toHaveLength(2);
  });

  test('are not asked to the board when none can be put', async () => {
    const { puts, put } = setup();
    expect(await put([{ monsterId: 'no-such', count: 2 }])).toStrictEqual({
      placed: 0,
      missing: 2,
    });
    expect(puts).toStrictEqual([]);
  });

  test('are no more than a paste can hold', async () => {
    const { put } = setup(table({ tokens: [] }, { ...openMap(20, 20), fog: false }));
    const { placed, missing } = await put([{ monsterId: 'skeleton', count: 70 }]);
    expect(placed + missing).toBe(70);
    expect(placed).toBe(40);
  });

  test('are all missing when the board is not there or refuses them', async () => {
    const { put } = setup();
    const foes = [{ monsterId: 'skeleton', count: 2 }];
    const none = { placed: 0, missing: 2 };
    expect(await put(foes, 'gm', 'b0000000-0000-4000-8000-0000000000ff')).toStrictEqual(none);
    expect(await put(foes, 'u1')).toStrictEqual(none);
  });
});
