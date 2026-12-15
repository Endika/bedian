import { describe, expect, it } from 'vitest';
import type { GridMap, Light } from '../../../../src/domain/board/GridMap';
import {
  computeVisibility,
  type Viewer,
  type Visibility,
} from '../../../../src/domain/board/visibility/computeVisibility';
import type { LightLevel } from '../../../../src/domain/board/visibility/lightLevels';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import type { Senses, VisionPolicy } from '../../../../src/domain/mechanics/VisionPolicy';
import { deepFreeze } from '../../mechanics/contractHelpers';
import { withTerrain } from '../moveFixtures';
import { drawMap, pictureOf, torch } from './visibilityFixtures';

const sight = (map: GridMap, viewers: Viewer[], lights: Light[] = [], policy = srdVision) =>
  computeVisibility(map, viewers, lights, policy);
const picture = (map: GridMap, visibility: Visibility): string[] =>
  pictureOf(map, (x, y) => visibility.inSight[y * map.width + x] === true);
const seenTokens = (visibility: Visibility): string[] => [...visibility.visibleTokens].sort();
const eye = (tokenId: string, darkvisionFeet?: number): Viewer =>
  darkvisionFeet === undefined ? { tokenId } : { tokenId, senses: { darkvisionFeet } };

/** A strip of `length` cells with a viewer V at the left end. */
const strip = (length: number, tokens: Record<number, string> = {}): GridMap =>
  drawMap([
    ' '.repeat(2 * length + 1),
    ` ${Array.from({ length }, (_, x) => (x === 0 ? 'V' : (tokens[x] ?? '.'))).join(' ')} `,
    ' '.repeat(2 * length + 1),
  ]);

describe('computeVisibility: the group', () => {
  it('sees nothing without viewers, and makes out no token', () => {
    const map = strip(4, { 3: 'T' });
    const result = sight(map, [], [torch(3, 0, 5, 10)]);
    expect(picture(map, result)).toEqual(['....']);
    expect(seenTokens(result)).toEqual([]);
    expect(result.light).toEqual(['dim', 'dim', 'bright', 'bright']);
  });

  it('pools the sight of every viewer', () => {
    const map = drawMap(['###########', '#V . . . W#', '###########']);
    const walled = drawMap(['###########', '#V .#.#. W#', '###########']);
    expect(picture(walled, sight(walled, [eye('V')]))).toEqual(['xx...']);
    expect(picture(walled, sight(walled, [eye('W')]))).toEqual(['...xx']);
    expect(picture(walled, sight(walled, [eye('V'), eye('W')]))).toEqual(['xx.xx']);
    expect(picture(map, sight(map, [eye('V')]))).toEqual(['xxxxx']);
  });

  it('ignores a viewer that is not on the map', () => {
    const map = strip(3);
    const result = sight(map, [eye('ghost'), eye('V')]);
    expect(picture(map, result)).toEqual(['xxx']);
    expect(seenTokens(result)).toEqual(['V']);
    expect(picture(map, sight(map, [eye('ghost')]))).toEqual(['...']);
    expect(seenTokens(sight(map, [eye('ghost')]))).toEqual([]);
  });

  it('keeps the light level of every cell, lit or not, in sight or not', () => {
    const map = drawMap(['#####', '#V#.#', '#####']);
    const result = sight(map, [eye('V')], [torch(1, 0, 0, 0)]);
    expect(result.light).toEqual(['dark', 'bright']);
    expect(picture(map, result)).toEqual(['x.']);
  });
});

describe('computeVisibility: ambient light', () => {
  const lit = (ambientLight: GridMap['ambientLight'], darkvisionFeet = 0) => {
    const map: GridMap = { ...strip(4, { 3: 'T' }), ambientLight };
    return { map, result: sight(map, [eye('V', darkvisionFeet)]) };
  };

  it('leaves a map with no lights unseen when it is dark', () => {
    const { map, result } = lit('dark');
    expect(picture(map, result)).toEqual(['xxxx']);
    expect(result.perceived).toEqual(['dim', 'dim', 'dim', 'dark']);
    expect(seenTokens(result)).toEqual(['V']);
  });

  it('makes out what is within two cells in the dark, whoever looks, and not what is three away', () => {
    const near = strip(4, { 2: 'T', 3: 'U' });
    const result = sight(near, [eye('V')]);
    expect(seenTokens(result)).toEqual(['T', 'V']);
    expect(result.perceived).toEqual(['dim', 'dim', 'dim', 'dark']);
    expect(seenTokens(sight(near, [eye('V', 0)]))).toEqual(['T', 'V']);
  });

  it('does not let near sight through a wall, nor reach past ten feet on a slant', () => {
    const walled = drawMap(['#####', '#V#T#', '#####']);
    expect(seenTokens(sight(walled, [eye('V')]))).toEqual(['V']);
    const diagonal = drawMap(['     ', ' V . ', '     ', ' . . ', '     ', ' . T ', '     ']);
    expect(seenTokens(sight(diagonal, [eye('V')]))).toEqual(['V']);
    expect(seenTokens(sight(diagonal, [eye('V', 15)]))).toEqual(['T', 'V']);
  });

  it('lets darkvision that reaches farther win, and a torch add to near sight', () => {
    const far = strip(14, { 3: 'T', 12: 'B' });
    expect(seenTokens(sight(far, [eye('V', 60)]))).toEqual(['B', 'T', 'V']);
    expect(seenTokens(sight(far, [eye('V', 5)]))).toEqual(['V']);
    expect(seenTokens(sight(far, [eye('V')], [torch(12, 0, 5, 5)]))).toEqual(['B', 'V']);
  });

  it('lets the normal sight make out everything in line of sight in dim light', () => {
    const { result } = lit('dim');
    expect(result.light).toEqual(['dim', 'dim', 'dim', 'dim']);
    expect(result.perceived).toEqual(['dim', 'dim', 'dim', 'dim']);
    expect(seenTokens(result)).toEqual(['T', 'V']);
  });

  it('shows everything in bright light, and darkvision changes nothing there', () => {
    expect(lit('bright').result.perceived).toEqual(['bright', 'bright', 'bright', 'bright']);
    expect(lit('bright', 60).result.perceived).toEqual(['bright', 'bright', 'bright', 'bright']);
  });

  it('still stops at walls', () => {
    const map: GridMap = { ...drawMap(['#####', '#V#.#', '#####']), ambientLight: 'dim' };
    const result = sight(map, [eye('V')]);
    expect(picture(map, result)).toEqual(['x.']);
    expect(result.perceived).toEqual(['dim', 'dark']);
  });

  it('puts a lamp over the ambient light', () => {
    const map: GridMap = { ...strip(4), ambientLight: 'dim' };
    expect(sight(map, [eye('V')], [torch(3, 0, 0, 0)]).light).toEqual([
      'dim',
      'dim',
      'dim',
      'bright',
    ]);
  });
});

describe('computeVisibility: without fog', () => {
  const map = (): GridMap => ({
    ...drawMap(['#######', '#V#.#T#', '#######']),
    fog: false,
  });
  const lightMap = (): GridMap => ({ ...drawMap(['#######', '#V . T#', '#######']), fog: false });

  it('puts every cell in sight and every token in view, with no viewer at all', () => {
    const open = map();
    const result = sight(open, []);
    expect(picture(open, result)).toEqual(['xxx']);
    expect(seenTokens(result)).toEqual(['T', 'V']);
    expect(result.inSight).toHaveLength(3);
  });

  it('still works out the light', () => {
    expect(sight(lightMap(), [], [torch(2, 0, 0, 5)]).light).toEqual(['dark', 'dim', 'bright']);
  });
});

describe('computeVisibility: what blocks sight', () => {
  const corridor = (edge: string): GridMap =>
    drawMap(['           ', ` V . .${edge}. . `, '           ']);

  it.each([
    ['a wall', '#', 'xxx..'],
    ['a closed door', 'd', 'xxx..'],
    ['a locked door', 'l', 'xxx..'],
    ['a secret door', 's', 'xxx..'],
    ['a secret door that stands open', 'u', 'xxx..'],
    ['an open door', 'o', 'xxxxx'],
    ['a window', '~', 'xxxxx'],
    ['nothing', ' ', 'xxxxx'],
  ])('through %s the viewer sees %s', (_name, edge, expected) => {
    const map = corridor(edge);
    expect(picture(map, sight(map, [eye('V')]))).toEqual([expected]);
  });

  it('opens a view when a door is opened', () => {
    const closed = corridor('d');
    const opened = corridor('o');
    expect(picture(closed, sight(closed, [eye('V')]))[0]).toBe('xxx..');
    expect(picture(opened, sight(opened, [eye('V')]))[0]).toBe('xxxxx');
  });

  it('is not stopped by terrain or by other tokens', () => {
    const map = withTerrain(
      withTerrain(drawMap(['       ', ' V W . ', '       ']), { x: 1, y: 0 }, 'impassable'),
      { x: 2, y: 0 },
      'water',
    );
    expect(picture(map, sight(map, [eye('V')]))).toEqual(['xxx']);
  });

  it('follows an L-shaped corridor only as far as the corner', () => {
    const lShape = (top: string, bottom: string) =>
      drawMap([
        '###########',
        `#${top}#`,
        '######### #',
        '#.#.#.#.#.#',
        '######### #',
        `#.#.#.#.#${bottom}#`,
        '###########',
      ]);
    const looking = (map: GridMap) => picture(map, sight(map, [eye('V')]));
    expect(looking(lShape('V . . . .', '.'))).toEqual(['xxxxx', '.....', '.....']);
    expect(looking(lShape('. . . . V', '.'))).toEqual(['xxxxx', '....x', '....x']);
    expect(looking(lShape('. . . . .', 'V'))).toEqual(['....x', '....x', '....x']);
  });
});

describe('computeVisibility: creatures and light', () => {
  it('does not see a creature in the dark that is in plain sight, unless it carries its own light', () => {
    const map = strip(4, { 3: 'T' });
    const result = sight(map, [eye('V')]);
    expect(picture(map, result)).toEqual(['xxxx']);
    expect(seenTokens(result)).toEqual(['V']);
    const lit = sight(map, [eye('V')], [torch(3, 0, 0, 0)]);
    expect(seenTokens(lit)).toEqual(['T', 'V']);
  });

  it('sees a creature in bright or dim light', () => {
    const map = strip(6, { 2: 'A', 5: 'B' });
    const result = sight(map, [eye('V')], [torch(2, 0, 5, 0), torch(5, 0, 0, 5)]);
    expect(result.light[2]).toBe('bright');
    expect(result.light[5]).toBe('bright');
    const onlyDim = sight(map, [eye('V')], [{ ...torch(3, 0, 0, 5), tokenId: null }]);
    expect(onlyDim.light.slice(2, 5)).toEqual(['dim', 'bright', 'dim']);
    expect(seenTokens(onlyDim)).toEqual(['A', 'V']);
    expect(seenTokens(result)).toEqual(['A', 'B', 'V']);
  });

  it('shows a viewer its own token even in the dark', () => {
    const map = strip(3);
    expect(seenTokens(sight(map, [eye('V')]))).toEqual(['V']);
  });

  it('lets a creature that carries a light be seen from afar in the dark', () => {
    const map = strip(6, { 5: 'T' });
    const result = sight(map, [eye('V')], [{ ...torch(0, 0, 5, 5), tokenId: 'T' }]);
    expect(seenTokens(result)).toEqual(['T', 'V']);
    expect(result.light).toEqual(['dark', 'dark', 'dark', 'dim', 'bright', 'bright']);
  });

  it('sees in the dark as far as darkvision reaches, and not one cell more', () => {
    const map = strip(14, { 12: 'B', 13: 'C' });
    expect(seenTokens(sight(map, [eye('V', 60)]))).toEqual(['B', 'V']);
    expect(seenTokens(sight(map, [eye('V', 65)]))).toEqual(['B', 'C', 'V']);
    expect(seenTokens(sight(map, [eye('V', 55)]))).toEqual(['V']);
    expect(seenTokens(sight(map, [eye('V', 0)]))).toEqual(['V']);
    expect(seenTokens(sight(map, [eye('V')]))).toEqual(['V']);
  });

  it('measures darkvision in a straight line, so a diagonal is longer than its rows and columns', () => {
    const map = drawMap([
      '         ',
      ' V . . . ',
      '         ',
      ' . . . . ',
      '         ',
      ' . . . . ',
      '         ',
      ' . . . . ',
      '         ',
      ' . . . T ',
      '         ',
    ]);
    expect(seenTokens(sight(map, [eye('V', 25)]))).toEqual(['T', 'V']);
    expect(seenTokens(sight(map, [eye('V', 24)]))).toEqual(['V']);
  });

  it('pools the darkvision of the group: any viewer that can see in the dark makes the creature out', () => {
    const map = drawMap([
      '           ',
      ' V . . . W ',
      '           ',
      ' . . . . . ',
      '           ',
      ' . . . T . ',
      '           ',
    ]);
    const blind = sight(map, [eye('V'), eye('W')]);
    expect(seenTokens(blind)).toEqual(['V', 'W']);
    expect(seenTokens(sight(map, [eye('V'), eye('W', 10)]))).toEqual(['V', 'W']);
    expect(seenTokens(sight(map, [eye('V'), eye('W', 15)]))).toEqual(['T', 'V', 'W']);
    expect(seenTokens(sight(map, [eye('V', 15), eye('W')]))).toEqual(['V', 'W']);
  });

  it('does not let a creature behind a wall be seen even if it is lit', () => {
    const map = drawMap(['         ', ' V .#T . ', '         ']);
    const result = sight(map, [eye('V')], [torch(2, 0, 20, 20)]);
    expect(seenTokens(result)).toEqual(['V']);
    expect(picture(map, result)).toEqual(['xx..']);
  });

  it('sees a lit creature through a window or an open door, and not through a closed or secret door', () => {
    const room = (edge: string) => drawMap(['         ', ` V .${edge}T . `, '         ']);
    for (const edge of ['~', 'o']) {
      expect(seenTokens(sight(room(edge), [eye('V')], [torch(2, 0, 10, 0)]))).toEqual(['T', 'V']);
    }
    for (const edge of ['#', 'd', 'l', 's', 'u']) {
      expect(seenTokens(sight(room(edge), [eye('V')], [torch(2, 0, 10, 0)]))).toEqual(['V']);
    }
  });

  it('keeps light from the other side of a wall out of the cells in sight', () => {
    const map = drawMap(['         ', ' V .#L . ', '         ']);
    const result = sight(map, [eye('V')], [{ ...torch(3, 0, 20, 20), tokenId: 'L' }]);
    expect(result.light).toEqual(['dark', 'dark', 'bright', 'bright']);
    expect(picture(map, result)).toEqual(['xx..']);
  });
});

describe('computeVisibility: large creatures', () => {
  const hall = drawMap([
    '             ',
    ' V . . A A . ',
    '             ',
    ' . . .#A A . ',
    '             ',
  ]);

  it('is visible when any one of its cells is in sight and lit', () => {
    expect(hall.tokens.find((token) => token.id === 'A')?.size).toBe(2);
    expect(seenTokens(sight(hall, [eye('V')], [torch(3, 0, 0, 0)]))).toEqual(['A', 'V']);
    expect(seenTokens(sight(hall, [eye('V')], [torch(4, 0, 0, 0)]))).toEqual(['A', 'V']);
    expect(seenTokens(sight(hall, [eye('V')]))).toEqual(['V']);
  });

  it('is not seen by the light of a cell that is out of sight, nor by sight of a cell in the dark', () => {
    const hidden = torch(4, 1, 0, 0);
    expect(picture(hall, sight(hall, [eye('V')], [hidden]))).toEqual(['xxxxxx', 'xxx...']);
    expect(seenTokens(sight(hall, [eye('V')], [hidden]))).toEqual(['V']);
  });

  it('is hidden when none of its cells are in sight', () => {
    const map = drawMap([
      '             ',
      ' V . .#A A . ',
      '             ',
      ' . . .#A A . ',
      '             ',
    ]);
    expect(seenTokens(sight(map, [eye('V')], [torch(3, 0, 40, 40)]))).toEqual(['V']);
  });

  it('looks from every one of its cells', () => {
    const big = drawMap(['         ', ' V V#. . ', '         ', ' V V . T ', '         ']);
    const small = drawMap(['         ', ' . V#. . ', '         ', ' . . . T ', '         ']);
    const lamp = [torch(3, 1, 0, 0)];
    expect(seenTokens(sight(big, [eye('V')], lamp))).toEqual(['T', 'V']);
    expect(seenTokens(sight(small, [eye('V')], lamp))).toEqual(['V']);
  });

  it('measures darkvision from the nearest of its cells', () => {
    const map = drawMap([
      '           ',
      ' V V . . T ',
      '           ',
      ' V V . . . ',
      '           ',
    ]);
    expect(seenTokens(sight(map, [eye('V', 15)]))).toEqual(['T', 'V']);
    expect(seenTokens(sight(map, [eye('V', 14)]))).toEqual(['V']);
  });
});

describe('computeVisibility: perceived light', () => {
  it('is dark where there is a clear line but no light, and the light where there is both', () => {
    const map = strip(5);
    const dark = sight(map, [eye('V')]);
    expect(dark.inSight).toEqual([true, true, true, true, true]);
    expect(dark.perceived).toEqual(['dim', 'dim', 'dim', 'dark', 'dark']);
    const lit = sight(map, [eye('V')], [torch(2, 0, 5, 5)]);
    expect(lit.light).toEqual(['dim', 'bright', 'bright', 'bright', 'dim']);
    expect(lit.perceived).toEqual(lit.light);
  });

  it('is dark for what is lit but out of sight', () => {
    const map = drawMap(['         ', ' V .#. . ', '         ']);
    const result = sight(map, [eye('V')], [torch(3, 0, 20, 20)]);
    expect(result.light).toEqual(['dark', 'dark', 'bright', 'bright']);
    expect(result.inSight).toEqual([true, true, false, false]);
    expect(result.perceived).toEqual(['dim', 'dim', 'dark', 'dark']);
  });

  it('follows what darkvision makes of the light, within its range only', () => {
    const map = strip(5);
    expect(sight(map, [eye('V', 10)]).perceived).toEqual(['dim', 'dim', 'dim', 'dark', 'dark']);
    const dimmed = sight(map, [eye('V', 10)], [torch(4, 0, 0, 20)]);
    expect(dimmed.light).toEqual(['dim', 'dim', 'dim', 'dim', 'bright']);
    expect(dimmed.perceived).toEqual(['bright', 'bright', 'bright', 'dim', 'bright']);
  });

  it('takes the best that any viewer with the cell in sight makes out', () => {
    const map = drawMap(['               ', ' V . . . . . W ', '               ']);
    const result = sight(map, [eye('V'), eye('W', 10)]);
    expect(result.perceived).toEqual(['dim', 'dim', 'dim', 'dark', 'dim', 'dim', 'dim']);
    expect(sight(map, [eye('W', 10), eye('V')]).perceived).toEqual(result.perceived);
  });

  it('is dark everywhere without viewers', () => {
    expect(sight(strip(3), [], [torch(1, 0)]).perceived).toEqual(['dark', 'dark', 'dark']);
  });

  it('is the light as it is without fog', () => {
    const map: GridMap = { ...strip(3), fog: false };
    const result = sight(map, [], [torch(0, 0, 0, 5)]);
    expect(result.perceived).toEqual(['bright', 'dim', 'dark']);
    expect(result.perceived).toEqual(result.light);
  });
});

describe('computeVisibility: the policy', () => {
  const map = drawMap(['         ', ' V . . T ', '         ']);
  const policyWith = (changes: Partial<VisionPolicy>): VisionPolicy => ({
    ...srdVision,
    ...changes,
  });

  it('is asked for the light, the distance in feet and the senses of the viewer, for each cell in sight', () => {
    const asked: [LightLevel, number, Senses][] = [];
    const spy = policyWith({
      perceivedLight(level, distanceFeet, senses) {
        asked.push([level, distanceFeet, senses]);
        return 'bright';
      },
    });
    const senses = { darkvisionFeet: 30 };
    sight(map, [{ tokenId: 'V', senses }], [torch(3, 0, 0, 0)], spy);
    expect(asked).toEqual([
      ['dark', 0, senses],
      ['dark', 5, senses],
      ['dark', 10, senses],
      ['bright', 15, senses],
    ]);
  });

  it('measures distance with the policy, from the cell of the viewer to the cell looked at', () => {
    const asked: [number, number, number][] = [];
    const spy = policyWith({
      distanceFeet(dx, dy, cellFeet) {
        asked.push([dx, dy, cellFeet]);
        return 0;
      },
    });
    const corner = drawMap(['     ', ' . . ', '     ', ' . V ', '     ']);
    sight(corner, [eye('V')], [], spy);
    expect(asked).toEqual([
      [-1, -1, 5],
      [0, -1, 5],
      [-1, 0, 5],
      [0, 0, 5],
    ]);
  });

  it('lets a policy that measures distance its own way decide how far darkvision reaches', () => {
    const near = policyWith({ distanceFeet: () => 0 });
    expect(seenTokens(sight(map, [eye('V', 5)], [], near))).toEqual(['T', 'V']);
    expect(seenTokens(sight(map, [eye('V', 5)]))).toEqual(['V']);
  });

  it('decides what is made out: a policy that sees nothing leaves only the own tokens', () => {
    const blind = policyWith({ perceivedLight: () => 'dark' });
    expect(seenTokens(sight(map, [eye('V')], [torch(3, 0, 20, 0)], blind))).toEqual(['V']);
  });

  it('decides what is made out: a policy that sees in the dark shows the creature without light', () => {
    const owl = policyWith({ perceivedLight: () => 'dim' });
    expect(seenTokens(sight(map, [eye('V')], [], owl))).toEqual(['T', 'V']);
  });

  it('uses the senses of each viewer for what that viewer sees', () => {
    const asked: number[] = [];
    const spy = policyWith({
      perceivedLight(_level, _distance, senses) {
        asked.push(senses.darkvisionFeet);
        return 'dark';
      },
    });
    const both = drawMap(['         ', ' V . . W ', '         ', ' . . T . ', '         ']);
    sight(both, [eye('V', 10), eye('W')], [], spy);
    expect([...new Set(asked)].sort()).toEqual([0, 10]);
  });
});

describe('computeVisibility: what it is given', () => {
  it('is not changed by it', () => {
    const map = deepFreeze(drawMap(['           ', ' V . .#T . ', '           ']));
    const viewers = deepFreeze([eye('V', 60)]);
    const lights = deepFreeze([torch(0, 0)]);
    expect(() => sight(map, viewers, lights)).not.toThrow();
  });

  it('gives the same answer every time', () => {
    const map = drawMap(['           ', ' V . . T . ', '           ']);
    const once = sight(map, [eye('V', 30)], [torch(3, 0)]);
    expect(sight(map, [eye('V', 30)], [torch(3, 0)])).toEqual(once);
  });
});
