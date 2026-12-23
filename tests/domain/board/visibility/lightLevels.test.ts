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

  it('stops at walls, closed, locked and secret doors, and shines through windows, open doors and gaps', () => {
    const room = (edge: string) => drawMap(['           ', ` . . .${edge}. . `, '           ']);
    const light = [torch(0, 0, 10, 10)];
    for (const edge of ['#', 'd', 'l', 's', 'u']) expect(lit(room(edge), light)).toEqual(['###..']);
    for (const edge of ['~', 'o', ' ']) expect(lit(room(edge), light)).toEqual(['###++']);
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
});
