import { describe, expect, test, vi } from 'vitest';
import {
  findOriginal,
  pendingForOriginal,
  saveToOriginal,
} from '../../../../src/application/board/table/originalMap';
import { withEdgeAt } from '../../../../src/domain/board/doors';
import type { Edge } from '../../../../src/domain/board/GridMap';
import { openMap } from '../../../domain/board/moveFixtures';
import { createFakeMapStore } from '../../../fakes/fakeMaps';

const ID = 'e0000000-0000-4000-8000-000000000001';
const A = { axis: 'vertical', index: 3 } as const;
const B = { axis: 'horizontal', index: 3 } as const;
const wall: Edge = { kind: 'wall' };

async function library(map = openMap(8, 8)) {
  const maps = createFakeMapStore().as('ana');
  await maps.create({ id: ID, name: 'La cripta', map });
  return maps;
}

describe('findOriginal', () => {
  test('reads the map the board was made from, when it has the size of the board', async () => {
    const maps = await library();
    const found = await findOriginal(maps, ID, openMap(8, 8));
    expect(found?.id).toBe(ID);
    expect(found?.name).toBe('La cripta');
  });

  test('is none for a board that came from no map', async () => {
    const maps = await library();
    expect(await findOriginal(maps, null, openMap(8, 8))).toBeNull();
    expect(await findOriginal(maps, undefined, openMap(8, 8))).toBeNull();
    expect(await findOriginal(maps, '', openMap(8, 8))).toBeNull();
  });

  test('does not ask the library at all for a board that came from no map', async () => {
    const maps = await library();
    const get = vi.spyOn(maps, 'get');
    for (const none of [null, undefined, '']) await findOriginal(maps, none, openMap(8, 8));
    expect(get).not.toHaveBeenCalled();
  });

  test('is none when the map is no longer in the library', async () => {
    const maps = await library();
    expect(
      await findOriginal(maps, 'e0000000-0000-4000-8000-0000000000ff', openMap(8, 8)),
    ).toBeNull();
  });

  test('is none when the map cannot be read', async () => {
    const maps = createFakeMapStore({ failWith: 'network' }).as('ana');
    expect(await findOriginal(maps, ID, openMap(8, 8))).toBeNull();
  });

  test('is none when the map has another width or another height than the board', async () => {
    const maps = await library(openMap(8, 8));
    expect(await findOriginal(maps, ID, openMap(9, 8))).toBeNull();
    expect(await findOriginal(maps, ID, openMap(8, 9))).toBeNull();
  });
});

describe('pendingForOriginal', () => {
  const board = withEdgeAt(withEdgeAt(openMap(8, 8), A, wall), B, {
    kind: 'secretDoor',
    state: 'closed',
  });

  test('names the touched edges that the original does not have as the board does, as the board has them', () => {
    expect(pendingForOriginal(board, openMap(8, 8), [A, B])).toStrictEqual([
      { edge: A, to: wall },
      { edge: B, to: { kind: 'secretDoor', state: 'closed' } },
    ]);
  });

  test('leaves out an edge the original already has, a door state apart', () => {
    const original = withEdgeAt(openMap(8, 8), A, wall);
    expect(pendingForOriginal(board, original, [A])).toStrictEqual([]);
    const other = withEdgeAt(openMap(8, 8), B, { kind: 'secretDoor', state: 'open' });
    expect(pendingForOriginal(board, other, [B])).toHaveLength(1);
  });

  test('leaves out edges that were not touched, even when they differ', () => {
    expect(pendingForOriginal(board, openMap(8, 8), [A])).toHaveLength(1);
    expect(pendingForOriginal(board, openMap(8, 8), [])).toStrictEqual([]);
  });

  test('leaves out an edge that is off either map', () => {
    expect(
      pendingForOriginal(board, openMap(8, 8), [{ axis: 'vertical', index: 99 }]),
    ).toStrictEqual([]);
    expect(
      pendingForOriginal(openMap(8, 8), openMap(2, 2), [{ axis: 'vertical', index: 20 }]),
    ).toStrictEqual([]);
  });
});

describe('saveToOriginal', () => {
  test('stores the original with the changes, which are read back, and answers the new version', async () => {
    const maps = await library();
    const stored = (await findOriginal(maps, ID, openMap(8, 8))) as NonNullable<
      Awaited<ReturnType<typeof findOriginal>>
    >;
    const saved = await saveToOriginal(maps, stored, [{ edge: A, to: wall }]);
    if (!saved.ok) throw new Error(saved.error);
    expect(saved.stored.map.edges.vertical[3]).toStrictEqual(wall);
    expect(saved.stored.updatedAt).not.toBe(stored.updatedAt);
    expect(saved.stored.name).toBe('La cripta');
    const again = await maps.get(ID);
    expect(again.ok && again.value?.map.edges.vertical[3]).toStrictEqual(wall);
    expect(again.ok && again.value?.updatedAt).toBe(saved.stored.updatedAt);
  });

  test('is a conflict when the map was changed elsewhere since it was read, and writes nothing', async () => {
    const maps = await library();
    const stored = (await findOriginal(maps, ID, openMap(8, 8))) as NonNullable<
      Awaited<ReturnType<typeof findOriginal>>
    >;
    await maps.update({ id: ID, name: 'Otra', map: openMap(8, 8) }, stored.updatedAt);
    expect(await saveToOriginal(maps, stored, [{ edge: A, to: wall }])).toStrictEqual({
      ok: false,
      error: 'conflict',
    });
    const now = await maps.get(ID);
    expect(now.ok && now.value?.map.edges.vertical[3]).toStrictEqual({ kind: 'none' });
  });

  test('is unreadable for an edge the map does not have, and failed for any other refusal', async () => {
    const maps = await library();
    const stored = (await findOriginal(maps, ID, openMap(8, 8))) as NonNullable<
      Awaited<ReturnType<typeof findOriginal>>
    >;
    expect(
      await saveToOriginal(maps, stored, [{ edge: { axis: 'vertical', index: 99 }, to: wall }]),
    ).toStrictEqual({
      ok: false,
      error: 'unreadable',
    });
    const down = createFakeMapStore({ failWith: 'network' }).as('ana');
    expect(await saveToOriginal(down, stored, [{ edge: A, to: wall }])).toStrictEqual({
      ok: false,
      error: 'failed',
    });
  });
});
