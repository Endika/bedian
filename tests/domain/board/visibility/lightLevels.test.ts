import { describe, expect, it } from 'vitest';
import type { GridMap, Light } from '../../../../src/domain/board/GridMap';
import {
  type LightLevel,
  lightLevels,
  lightReach,
} from '../../../../src/domain/board/visibility/lightLevels';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import type { VisionPolicy } from '../../../../src/domain/mechanics/VisionPolicy';
import { deepFreeze } from '../../mechanics/contractHelpers';
import { openMap } from '../moveFixtures';
import { drawMap, torch } from './visibilityFixtures';

const GLYPH: Record<LightLevel, string> = { bright: '#', dim: '+', dark: '.' };

const lit = (map: GridMap, lights: Light[], policy: VisionPolicy = srdVision): string[] => {
  const levels = lightLevels(map, buildOpacity(map, SIGHT_SCALE), lights, policy);
  return Array.from({ length: map.height }, (_, y) =>
    levels
      .slice(y * map.width, (y + 1) * map.width)
      .map((level) => GLYPH[level])
      .join(''),
  );
};

describe('lightLevels', () => {
  it('lets the ambient light of the map be the least light of every cell', () => {
    const grid = (ambientLight: GridMap['ambientLight']) =>
      lit({ ...openMap(5, 5), ambientLight }, []);
    expect(grid('dark')).toEqual(['.....', '.....', '.....', '.....', '.....']);
    expect(grid('dim')).toEqual(['+++++', '+++++', '+++++', '+++++', '+++++']);
    expect(grid('bright')).toEqual(['#####', '#####', '#####', '#####', '#####']);
  });

  it('keeps the best of the ambient light and the lights', () => {
    const map: GridMap = { ...openMap(9, 1), ambientLight: 'dim' };
    expect(lit(map, [torch(4, 0, 0, 5)])).toEqual(['++++#++++']);
    expect(lit({ ...map, ambientLight: 'bright' }, [torch(4, 0, 0, 5)])).toEqual(['#########']);
  });

  it('leaves the ambient light out when asked for the light of the lamps alone', () => {
    const map: GridMap = { ...openMap(9, 1), ambientLight: 'bright' };
    const levels = lightLevels(
      map,
      buildOpacity(map, SIGHT_SCALE),
      [torch(4, 0, 0, 5)],
      srdVision,
      'dark',
    );
    expect(levels.map((level) => GLYPH[level]).join('')).toBe('...+#+...');
  });

  it('is dark where no light shines', () => {
    expect(lit(openMap(5, 5), [])).toEqual(['.....', '.....', '.....', '.....', '.....']);
  });

  it('makes a circle of bright light and a ring of dim light, measured in a straight line between centres', () => {
    const rows = lit(openMap(11, 11), [torch(5, 5, 10, 10)]);
    expect(rows).toEqual([
      '...........',
      '.....+.....',
      '...+++++...',
      '..+++#+++..',
      '..++###++..',
      '.++#####++.',
      '..++###++..',
      '..+++#+++..',
      '...+++++...',
      '.....+.....',
      '...........',
    ]);
  });

  it('includes the cells exactly on a radius and none beyond it', () => {
    const rows = lit(openMap(13, 13), [torch(6, 6, 15, 10)]);
    expect(rows[6]).toBe('.++#######++.');
    expect(rows[2]?.[3]).toBe('+');
    expect(rows[1]?.[3]).toBe('.');
    expect(lit(openMap(13, 13), [torch(6, 6, 25, 0)])[10]).toBe('...#######...');
  });

  it('lights its own cell even without a bright radius, and has no dim ring when it has none', () => {
    expect(lit(openMap(5, 5), [torch(2, 2, 0, 5)])).toEqual([
      '.....',
      '..+..',
      '.+#+.',
      '..+..',
      '.....',
    ]);
    expect(lit(openMap(5, 5), [torch(2, 2, 5, 0)])).toEqual([
      '.....',
      '..#..',
      '.###.',
      '..#..',
      '.....',
    ]);
  });

  it('reaches the last row and the last column of the map', () => {
    expect(lit(openMap(5, 4), [torch(4, 3, 5, 5)])).toEqual(['.....', '....+', '...+#', '..+##']);
  });

  it('takes the best light of those that reach a cell, whatever their order', () => {
    const map = openMap(9, 3);
    const strong = torch(0, 1, 10, 0);
    const weak = torch(8, 1, 0, 15);
    expect(lit(map, [strong, weak])[1]).toBe('###..+++#');
    expect(lit(map, [weak, strong])[1]).toBe('###..+++#');
  });

  it('stops at walls, closed, locked and secret doors, and shines through windows, open doors and gaps', () => {
    const room = (edge: string) => drawMap(['           ', ` . . .${edge}. . `, '           ']);
    const light = [torch(0, 0, 10, 10)];
    for (const edge of ['#', 'd', 'l', 's', 'u']) expect(lit(room(edge), light)).toEqual(['###..']);
    for (const edge of ['~', 'o', ' ']) expect(lit(room(edge), light)).toEqual(['###++']);
  });

  it('does not light the other side of a wall from a light that is right next to it', () => {
    const map = drawMap(['     ', ' .#. ', '     ']);
    expect(lit(map, [torch(0, 0, 10, 10)])).toEqual(['#.']);
  });

  it('moves a light with the token that carries it, and ignores the cell it was set on', () => {
    const map = drawMap(['     ', ' . A ', '     ', ' . . ', '     ']);
    const carried: Light = { ...torch(0, 0, 0, 0), tokenId: 'A' };
    expect(lit(map, [carried])).toEqual(['.#', '..']);
  });

  it('shines from every cell of a large token', () => {
    const map = drawMap([
      '           ',
      ' . A A . . ',
      '           ',
      ' . A A . . ',
      '           ',
      ' . . . . . ',
      '           ',
    ]);
    const carried: Light = { ...torch(0, 0, 0, 0), tokenId: 'A' };
    expect(lit(map, [carried])).toEqual(['.##..', '.##..', '.....']);
  });

  it('shines from nowhere when the token that carries it is not on the map', () => {
    const lost: Light = { ...torch(1, 1, 20, 20), tokenId: 'gone' };
    expect(lit(openMap(3, 3), [lost])).toEqual(['...', '...', '...']);
    const other = drawMap([
      '       ',
      ' . . . ',
      '       ',
      ' . A . ',
      '       ',
      ' . . . ',
      '       ',
    ]);
    expect(lit(other, [lost])).toEqual(['...', '...', '...']);
  });

  it('measures distance as the policy does', () => {
    const squares: VisionPolicy = {
      ...srdVision,
      distanceFeet: (dx, dy, cellFeet) => Math.max(Math.abs(dx), Math.abs(dy)) * cellFeet,
    };
    expect(lit(openMap(5, 5), [torch(2, 2, 10, 0)], squares)).toEqual([
      '#####',
      '#####',
      '#####',
      '#####',
      '#####',
    ]);
    expect(lit(openMap(5, 5), [torch(2, 2, 10, 0)])).toEqual([
      '..#..',
      '.###.',
      '#####',
      '.###.',
      '..#..',
    ]);
  });

  it('measures distance in feet, whatever the size of a cell', () => {
    const map = { ...openMap(9, 1), cellFeet: 10 };
    expect(lit(map, [torch(0, 0, 20, 20)])[0]).toBe('###++....');
  });

  it('sweeps no farther than the light can reach', () => {
    const map = openMap(60, 60);
    const opacity = buildOpacity(map, SIGHT_SCALE);
    let reads = 0;
    const counted = {
      ...opacity,
      opaque: new Proxy(opacity.opaque, {
        get(target, key) {
          reads++;
          return Reflect.get(target, key);
        },
      }),
    };
    const levels = lightLevels(map, counted, [torch(30, 30, 5, 7)], srdVision);
    expect(levels.filter((level) => level !== 'dark')).toHaveLength(21);
    expect(reads).toBeGreaterThan(0);
    expect(reads).toBeLessThan(400);
  });

  it('does not change what it is given', () => {
    const map = deepFreeze(openMap(5, 5));
    const lights = deepFreeze([torch(2, 2)]);
    const opacity = buildOpacity(map, SIGHT_SCALE);
    expect(() => lightLevels(map, opacity, lights, srdVision)).not.toThrow();
  });
});

describe('lightReach', () => {
  const reached = (map: GridMap, light: Light): string[] => {
    const cells = lightReach(map, buildOpacity(map, SIGHT_SCALE), light);
    return Array.from({ length: map.height }, (_, y) =>
      Array.from(cells.slice(y * map.width, (y + 1) * map.width), (c) => (c ? 'x' : '.')).join(''),
    );
  };

  it('is every cell within the outer radius, and no more', () => {
    expect(reached(openMap(9, 1), torch(4, 0, 5, 5))).toEqual(['..xxxxx..']);
    expect(reached(openMap(9, 1), torch(4, 0, 0, 0))).toEqual(['....x....']);
  });

  it('stops at walls, closed, locked and secret doors, and passes windows, open doors and gaps', () => {
    const room = (edge: string) => drawMap(['           ', ` . . .${edge}. . `, '           ']);
    const light = torch(0, 0, 20, 20);
    for (const edge of ['#', 'd', 'l', 's', 'u'])
      expect(reached(room(edge), light)).toEqual(['xxx..']);
    for (const edge of ['~', 'o', ' ']) expect(reached(room(edge), light)).toEqual(['xxxxx']);
  });

  it('follows the token that carries the light, from every cell of its footprint', () => {
    const map = drawMap([
      '           ',
      ' . A A . . ',
      '           ',
      ' . A A . . ',
      '           ',
      ' . . . . . ',
      '           ',
    ]);
    const carried: Light = { ...torch(4, 2, 0, 0), tokenId: 'A' };
    expect(reached(map, carried)).toEqual(['.xx..', '.xx..', '.....']);
  });

  it('keeps the cells that only some origin of a large token sees', () => {
    const map = drawMap([
      '           ',
      ' A A . . . ',
      '           ',
      ' A A#. . . ',
      '           ',
      ' . . . . . ',
      '           ',
    ]);
    const carried: Light = { ...torch(0, 0, 15, 0), tokenId: 'A' };
    expect(reached(map, carried)).toEqual(['xxxxx', 'xx.xx', 'xxx.x']);
  });

  it('reaches nothing when the token that carries it is not on the map', () => {
    const lost: Light = { ...torch(1, 1, 20, 20), tokenId: 'gone' };
    expect(reached(openMap(3, 3), lost)).toEqual(['...', '...', '...']);
  });

  it('reaches `extraCells` farther when asked', () => {
    const map = openMap(9, 1);
    const cells = (extra: number) =>
      Array.from(
        lightReach(map, buildOpacity(map, SIGHT_SCALE), torch(4, 0, 5, 5), extra),
        String,
      ).join('');
    expect(cells(0)).toBe('001111100');
    expect(cells(1)).toBe('011111110');
  });

  it('stays inside the map at its edges', () => {
    expect(reached(openMap(3, 3), torch(0, 0, 100, 100))).toEqual(['xxx', 'xxx', 'xxx']);
  });
});
