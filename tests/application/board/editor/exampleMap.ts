import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { placeLight } from '../../../../src/application/board/editor/commands/lights';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import { placeToken } from '../../../../src/application/board/editor/commands/tokens';
import {
  addZoneCells,
  createZone,
  updateZone,
} from '../../../../src/application/board/editor/commands/zones';
import { LIGHT_PRESETS } from '../../../../src/application/board/editor/entities';
import { horizontalIndex, verticalIndex } from '../../../../src/domain/board/edges';
import type { GridMap } from '../../../../src/domain/board/GridMap';

const preset = (id: string) => {
  const {
    id: _id,
    label: _label,
    ...shape
  } = LIGHT_PRESETS.find((p) => p.id === id) as never as {
    id: string;
    label: string;
    brightFeet: number;
    dimFeet: number;
    color: string;
    flicker: 'none' | 'torch' | 'magic';
  };
  return shape;
};

const enemy = (
  id: string,
  label: string,
  category: 'small' | 'medium' | 'large' | 'huge',
  x: number,
  y: number,
  hidden = false,
) => ({
  id,
  x,
  y,
  category,
  label,
  kind: 'monster' as const,
  side: 'foe' as const,
  hidden,
  monsterId: null,
});

/** A crypt of 16 by 12 cells with a trap, a secret door, three lights and five enemies, built only with the editor commands. */
export function exampleMap(): GridMap {
  const width = 16;
  const height = 12;
  let map = blankMap(width, height);

  for (let x = 0; x < width; x++) {
    map = paintEdge(
      map,
      { axis: 'horizontal', index: horizontalIndex(width, x, 0) },
      { kind: 'wall' },
    );
    map = paintEdge(
      map,
      { axis: 'horizontal', index: horizontalIndex(width, x, height) },
      { kind: 'wall' },
    );
  }
  for (let y = 0; y < height; y++) {
    map = paintEdge(map, { axis: 'vertical', index: verticalIndex(width, 0, y) }, { kind: 'wall' });
    map = paintEdge(
      map,
      { axis: 'vertical', index: verticalIndex(width, width, y) },
      { kind: 'wall' },
    );
  }
  for (let y = 0; y < height; y++) {
    const edge =
      y === 5
        ? ({ kind: 'secretDoor', state: 'closed' } as const)
        : y === 8
          ? ({ kind: 'door', state: 'open' } as const)
          : { kind: 'wall' as const };
    map = paintEdge(map, { axis: 'vertical', index: verticalIndex(width, 8, y) }, edge);
  }
  map = paintTerrain(map, { x: 12, y: 9 }, 'water', 3);
  map = paintTerrain(map, { x: 3, y: 9 }, 'difficult', 1);

  map = createZone(map, {
    id: 'zone-trap',
    kind: 'trap',
    name: 'Dardos del pasillo',
    cells: [5 * width + 6, 5 * width + 7],
  });
  map = addZoneCells(map, 'zone-trap', [6 * width + 6, 6 * width + 7]);
  map = updateZone(map, 'zone-trap', { dc: 14, skillId: 'perception' });
  map = createZone(map, {
    id: 'zone-secret',
    kind: 'secret',
    name: 'Puerta del archivo',
    cells: [5 * width + 7, 5 * width + 8],
  });
  map = createZone(map, {
    id: 'zone-area',
    kind: 'area',
    name: 'Cámara del altar',
    cells: [2 * width + 11, 2 * width + 12, 3 * width + 11, 3 * width + 12],
  });

  map = placeLight(map, { ...preset('torch'), id: 'light-torch', x: 2, y: 2 });
  map = placeLight(map, { ...preset('lantern'), id: 'light-lantern', x: 10, y: 3 });
  map = placeLight(map, { ...preset('light-spell'), id: 'light-spell', x: 4, y: 8 });

  map = placeToken(map, enemy('e1', 'Goblin', 'small', 3, 3));
  map = placeToken(map, enemy('e2', 'Goblin arquero', 'small', 5, 9));
  map = placeToken(map, enemy('e3', 'Ogro', 'large', 11, 2));
  map = placeToken(map, enemy('e4', 'Asesino', 'medium', 9, 6, true));
  map = placeToken(map, enemy('e5', 'Dragón joven', 'huge', 12, 8));
  return map;
}
