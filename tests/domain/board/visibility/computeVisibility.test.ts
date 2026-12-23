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

  it('ignores a viewer that is not on the map', () => {
    const map = strip(3);
    const result = sight(map, [eye('ghost'), eye('V')]);
    expect(picture(map, result)).toEqual(['xxx']);
    expect(seenTokens(result)).toEqual(['V']);
    expect(picture(map, sight(map, [eye('ghost')]))).toEqual(['...']);
    expect(seenTokens(sight(map, [eye('ghost')]))).toEqual([]);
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
});

describe('computeVisibility: without fog', () => {
  const map = (): GridMap => ({
    ...drawMap(['#######', '#V#.#T#', '#######']),
    fog: false,
  });

  it('puts every cell in sight and every token in view, with no viewer at all', () => {
    const open = map();
    const result = sight(open, []);
    expect(picture(open, result)).toEqual(['xxx']);
    expect(seenTokens(result)).toEqual(['T', 'V']);
    expect(result.inSight).toHaveLength(3);
  });
});

describe('computeVisibility: what blocks sight', () => {
  const corridor = (edge: string): GridMap =>
    drawMap(['           ', ` V . .${edge}. . `, '           ']);

  it.each([
    ['a secret door that stands open', 'u', 'xxx..'],
    ['nothing', ' ', 'xxxxx'],
  ])('through %s the viewer sees %s', (_name, edge, expected) => {
    const map = corridor(edge);
    expect(picture(map, sight(map, [eye('V')]))).toEqual([expected]);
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

  it('shows a viewer its own token even in the dark', () => {
    const map = strip(3);
    expect(seenTokens(sight(map, [eye('V')]))).toEqual(['V']);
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

  it('sees a lit creature through a window or an open door, and not through a closed or secret door', () => {
    const room = (edge: string) => drawMap(['         ', ` V .${edge}T . `, '         ']);
    for (const edge of ['~', 'o']) {
      expect(seenTokens(sight(room(edge), [eye('V')], [torch(2, 0, 10, 0)]))).toEqual(['T', 'V']);
    }
    for (const edge of ['#', 'd', 'l', 's', 'u']) {
      expect(seenTokens(sight(room(edge), [eye('V')], [torch(2, 0, 10, 0)]))).toEqual(['V']);
    }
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

  it('lets a policy that measures distance its own way decide how far darkvision reaches', () => {
    const near = policyWith({ distanceFeet: () => 0 });
    expect(seenTokens(sight(map, [eye('V', 5)], [], near))).toEqual(['T', 'V']);
    expect(seenTokens(sight(map, [eye('V', 5)]))).toEqual(['V']);
  });

  it('decides what is made out: a policy that sees nothing leaves only the own tokens', () => {
    const blind = policyWith({ perceivedLight: () => 'dark' });
    expect(seenTokens(sight(map, [eye('V')], [torch(3, 0, 20, 0)], blind))).toEqual(['V']);
  });
});

describe('computeVisibility: what it is given', () => {
  it('is not changed by it', () => {
    const map = deepFreeze(drawMap(['           ', ' V . .#T . ', '           ']));
    const viewers = deepFreeze([eye('V', 60)]);
    const lights = deepFreeze([torch(0, 0)]);
    expect(() => sight(map, viewers, lights)).not.toThrow();
  });
});
