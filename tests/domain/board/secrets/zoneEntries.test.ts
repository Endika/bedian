import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import { zoneEntries } from '../../../../src/domain/board/secrets/zoneEntries';

const WIDTH = 10;
const map = { width: WIDTH };
const at = (x: number, y: number) => y * WIDTH + x;
const row = (...xs: number[]): Cell[] => xs.map((x) => ({ x, y: 0 }));
const zone = (id: string, ...cells: number[]) => ({ id, cells });

describe('the zones a walk goes into', () => {
  it('is each zone at the first step that puts the creature on it, counted in cells walked', () => {
    const zones = [zone('losa', at(3, 0)), zone('foso', at(5, 0), at(6, 0))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, row(1, 2, 3, 4, 5, 6), 1)).toStrictEqual([
      { zoneId: 'losa', steps: 3 },
      { zoneId: 'foso', steps: 5 },
    ]);
  });

  it('counts the zone the creature goes back into after it left it, once and at the first time', () => {
    const zones = [zone('sala', at(0, 0), at(2, 0))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, row(1, 2, 1, 2), 1)).toStrictEqual([
      { zoneId: 'sala', steps: 2 },
    ]);
  });
});
