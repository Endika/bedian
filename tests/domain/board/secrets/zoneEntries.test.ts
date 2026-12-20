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

  it('is nothing for a walk that does not touch a zone', () => {
    expect(zoneEntries(map, [zone('losa', at(8, 0))], { x: 0, y: 0 }, row(1, 2), 1)).toStrictEqual(
      [],
    );
  });

  it('does not count the zone the creature starts on, nor going on inside it', () => {
    const zones = [zone('sala', at(0, 0), at(1, 0), at(2, 0))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, row(1, 2), 1)).toStrictEqual([]);
  });

  it('counts the zone the creature goes back into after it left it, once and at the first time', () => {
    const zones = [zone('sala', at(0, 0), at(2, 0))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, row(1, 2, 1, 2), 1)).toStrictEqual([
      { zoneId: 'sala', steps: 2 },
    ]);
  });

  it('goes by the whole footprint: a large creature goes in with any of its cells and out with all of them', () => {
    const zones = [zone('losa', at(2, 1))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, row(1, 2), 2)).toStrictEqual([
      { zoneId: 'losa', steps: 1 },
    ]);
    expect(zoneEntries(map, zones, { x: 1, y: 0 }, row(2, 3), 2)).toStrictEqual([]);
  });

  it('puts the zones that are gone into at the same step in the order the zones come', () => {
    const zones = [zone('b', at(1, 0)), zone('a', at(1, 0))];
    expect(
      zoneEntries(map, zones, { x: 0, y: 0 }, row(1), 1).map(({ zoneId }) => zoneId),
    ).toStrictEqual(['b', 'a']);
  });

  it('goes into a zone on a diagonal step as on any other', () => {
    const zones = [zone('losa', at(1, 1))];
    expect(zoneEntries(map, zones, { x: 0, y: 0 }, [{ x: 1, y: 1 }], 1)).toStrictEqual([
      { zoneId: 'losa', steps: 1 },
    ]);
  });

  it('is nothing for a walk of no cells', () => {
    expect(zoneEntries(map, [zone('losa', at(0, 0))], { x: 0, y: 0 }, [], 1)).toStrictEqual([]);
  });
});
