import { describe, expect, test } from 'vitest';
import { withSheetHitPoints } from '../../../src/server/board/sheetHitPoints';
import { boardToken, FOE, T1, T2, table } from './boardFixtures';

const CHARACTER = 'e0000000-0000-4000-8000-000000000001';

function setup() {
  const store = table();
  store.board.tokens = [
    boardToken({ id: T1, characterId: CHARACTER, hpCurrent: 1, hpMax: 1 }),
    boardToken({ id: T2, characterId: null }),
    boardToken({ id: FOE, side: 'foe', hpCurrent: 4, hpMax: 9 }),
  ];
  const read = withSheetHitPoints(store, store);
  const tokenOf = async (id: string) =>
    (await read.load(store.board.id))?.tokens.find((token) => token.id === id);
  return { store, read, tokenOf };
}

describe('withSheetHitPoints', () => {
  test('a token of a character has the hit points of the sheet, not its own', async () => {
    const { store, tokenOf } = setup();
    store.sheets.set(CHARACTER, { current: 12, max: 30 });
    expect(await tokenOf(T1)).toMatchObject({ hpCurrent: 12, hpMax: 30 });
  });

  test('the other tokens keep their own', async () => {
    const { store, tokenOf } = setup();
    store.sheets.set(CHARACTER, { current: 12, max: 30 });
    expect(await tokenOf(FOE)).toMatchObject({ hpCurrent: 4, hpMax: 9 });
    expect(await tokenOf(T2)).toMatchObject({ hpCurrent: null, hpMax: null });
  });

  test('a sheet that cannot be read, or gives no count, leaves the token with none', async () => {
    const { store, tokenOf } = setup();
    expect(await tokenOf(T1)).toMatchObject({ hpCurrent: null, hpMax: null });
    store.sheets.set(CHARACTER, { current: 3, max: 0 });
    expect(await tokenOf(T1)).toMatchObject({ hpCurrent: null, hpMax: null });
  });

  test('what is left is kept within the sheet maximum', async () => {
    const { store, tokenOf } = setup();
    store.sheets.set(CHARACTER, { current: 40, max: 30 });
    expect(await tokenOf(T1)).toMatchObject({ hpCurrent: 30, hpMax: 30 });
    store.sheets.set(CHARACTER, { current: -2, max: 30 });
    expect(await tokenOf(T1)).toMatchObject({ hpCurrent: 0, hpMax: 30 });
  });

  test('a failing read serves the board all the same, with none for the characters', async () => {
    const { store, read } = setup();
    store.of = async () => {
      throw new Error('down');
    };
    const board = await read.load(store.board.id);
    expect(board?.tokens.map((token) => token.hpCurrent)).toStrictEqual([null, null, 4]);
  });

  test('asks nothing when no token stands for a character', async () => {
    const { store, read } = setup();
    store.board.tokens = store.board.tokens.filter((token) => token.characterId === null);
    let asked = 0;
    store.of = async () => {
      asked++;
      return new Map();
    };
    await read.load(store.board.id);
    expect(asked).toBe(0);
  });

  test('a board that is not there is not there', async () => {
    const { read } = setup();
    expect(await read.load('b0000000-0000-4000-8000-0000000000ff')).toBeNull();
  });

  test('the rest of the store is the store', async () => {
    const { store, read } = setup();
    expect(await read.loadFog(store.board.id, 8, 8)).toStrictEqual(
      await store.loadFog(store.board.id, 8, 8),
    );
  });
});
