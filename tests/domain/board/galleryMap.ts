import type { GridMap, Terrain } from '../../../src/domain/board/GridMap';
import { openMap } from './moveFixtures';

/** The board «La galería de las velas»: 38 by 9, rock (3) around rooms and a corridor of normal floor (0). */
export const GALLERY = [
  '33333333333333333333333333333333333333',
  '30000033330000333333333333333300000003',
  '30000033330000333333333333333300000003',
  '30000000000000000000000000000000000003',
  '30000000000000000000000000000000000003',
  '30000033333333333333330000333300000003',
  '30000033333333333333330000333300000003',
  '33333333333333333333333333333333333333',
  '33333333333333333333333333333333333333',
] as const;

export function galleryMap(): GridMap {
  const rows = GALLERY.map((row) => [...row]);
  return {
    ...openMap(38, 9),
    terrain: rows.flat().map((digit): Terrain => (digit === '3' ? 'impassable' : 'normal')),
  };
}
