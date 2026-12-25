import { expect, test } from 'vitest';
import type { Zone, ZoneKind } from '../../../src/domain/board/GridMap';
import { roomsOf } from '../../../src/domain/board/rooms';

const zone = (kind: ZoneKind, name: string, cells: number[]): Zone => ({
  id: name,
  kind,
  name,
  dc: null,
  skillId: null,
  cells,
});

test('the rooms are the areas, by name and cells, and nothing that hides', () => {
  const zones = [
    zone('area', 'Nave', [0, 1]),
    zone('secret', 'Nicho', [2]),
    zone('trap', 'Losa', [3]),
    zone('trigger', 'Aviso', [4]),
    zone('area', 'Cripta', [5]),
  ];
  expect(roomsOf({ zones })).toStrictEqual([
    { name: 'Nave', cells: [0, 1] },
    { name: 'Cripta', cells: [5] },
  ]);
});
