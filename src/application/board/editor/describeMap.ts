import { type Cell, horizontalIndex, verticalIndex } from '../../../domain/board/edges';
import type { Diagonal, Edge, GridMap, Material, Terrain } from '../../../domain/board/GridMap';
import { type PropDefinition, propById } from '../../../domain/board/propCatalog';
import { propCells, propsOf } from '../../../domain/board/props';
import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import { describeAmbience } from '../ambience/AmbienceLayer';
import { CATEGORY_LABELS, SIDE_LABELS, ZONE_KIND_LABELS } from './entities';
import { MATERIAL_LABELS } from './floor';

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

function countEdges(map: GridMap, match: (edge: Edge) => boolean): number {
  return [...map.edges.horizontal, ...map.edges.vertical].filter(match).length;
}

function countTerrain(map: GridMap, terrain: Terrain): number {
  return map.terrain.filter((cell) => cell === terrain).length;
}

/**
 * What the map holds, in words, for those who cannot see the canvas: «12 muros, 2 puertas…». A view
 * for the game master: it counts hidden tokens and every zone. What players hear is built from
 * `domain/board/privacy`, never from this.
 */
export function describeMap(map: GridMap): string {
  const kind = (wanted: Edge['kind']) => countEdges(map, (edge) => edge.kind === wanted);
  const parts: string[] = [];
  const add = (count: number, one: string, many: string) => {
    if (count > 0) parts.push(plural(count, one, many));
  };
  add(kind('wall'), 'muro', 'muros');
  add(
    map.diagonals.filter((diagonal) => diagonal !== 'none').length,
    'muro en diagonal',
    'muros en diagonal',
  );
  add(kind('door'), 'puerta', 'puertas');
  add(kind('window'), 'ventana', 'ventanas');
  add(kind('secretDoor'), 'puerta secreta', 'puertas secretas');
  add(countTerrain(map, 'difficult'), 'casilla de terreno difícil', 'casillas de terreno difícil');
  add(countTerrain(map, 'water'), 'casilla de agua', 'casillas de agua');
  add(countTerrain(map, 'impassable'), 'casilla intransitable', 'casillas intransitables');

  add(
    map.floor.filter((material) => material !== null).length,
    'casilla con suelo pintado',
    'casillas con suelo pintado',
  );
  add(propsOf(map).length, 'objeto', 'objetos');
  add(map.zones.length, 'zona', 'zonas');
  add(map.lights.length, 'luz', 'luces');
  add(map.tokens.length, 'ficha', 'fichas');

  const size = `Mapa de ${map.width} por ${map.height} casillas`;
  const content = parts.length > 0 ? parts.join(', ') : 'sin muros, puertas ni terreno todavía';
  const fog = `Niebla ${map.fog ? 'activada' : 'desactivada'}.`;
  return `${size}: ${content}. ${map.background ? `Con imagen de fondo. ${fog}` : fog}`;
}

const TERRAIN_WORDS: Readonly<Record<Terrain, string>> = {
  normal: 'terreno normal',
  difficult: 'terreno difícil',
  water: 'agua',
  impassable: 'intransitable',
};

const DOOR_STATE_WORDS = { closed: 'cerrada', open: 'abierta', locked: 'con llave' } as const;

function edgeWords(edge: Edge): string | null {
  switch (edge.kind) {
    case 'none':
      return null;
    case 'wall':
      return 'muro';
    case 'window':
      return 'ventana';
    case 'door':
      return `puerta ${DOOR_STATE_WORDS[edge.state]}`;
    default:
      return `puerta secreta ${DOOR_STATE_WORDS[edge.state]}`;
  }
}

/** One cell in words, as the game master's view (hidden tokens and every zone included, see `describeMap`): where it is, its terrain and what lies on each of its sides, for the cursor to be heard. */
export function describeCell(map: GridMap, cell: Cell, unit: DistanceUnit): string {
  const { width, edges } = map;
  const sides = [
    ['norte', edges.horizontal[horizontalIndex(width, cell.x, cell.y)]],
    ['este', edges.vertical[verticalIndex(width, cell.x + 1, cell.y)]],
    ['sur', edges.horizontal[horizontalIndex(width, cell.x, cell.y + 1)]],
    ['oeste', edges.vertical[verticalIndex(width, cell.x, cell.y)]],
  ] as const;
  const found = sides.flatMap(([side, edge]) => {
    const words = edgeWords(edge as Edge);
    return words ? [`${words} al ${side}`] : [];
  });
  const material = map.floor[cell.y * width + cell.x] as Material | null;
  const ground = TERRAIN_WORDS[map.terrain[cell.y * width + cell.x] as Terrain];
  const terrain =
    material === null ? ground : `${ground}, suelo de ${MATERIAL_LABELS[material].toLowerCase()}`;
  const here = [...thingsAt(map, cell, unit)];
  const tail = here.length > 0 ? `; ${here.join('; ')}` : '';
  return `columna ${cell.x + 1}, fila ${cell.y + 1}: ${terrain}; ${found.length > 0 ? found.join(', ') : 'sin bordes'}${tail}`;
}

const DIAGONAL_WORDS = { backslash: 'descendente', slash: 'ascendente' } as const;

function* thingsAt(map: GridMap, cell: Cell, unit: DistanceUnit): Generator<string> {
  const diagonal = map.diagonals[cell.y * map.width + cell.x] as Diagonal;
  if (diagonal !== 'none') yield `muro en diagonal ${DIAGONAL_WORDS[diagonal]}`;
  for (const prop of propsOf(map)) {
    if (propCells(prop).some(({ x, y }) => x === cell.x && y === cell.y)) {
      yield `objeto: ${(propById(prop.propId) as PropDefinition).name.toLowerCase()}`;
    }
  }
  for (const token of map.tokens) {
    const covers =
      cell.x >= token.x &&
      cell.x < token.x + token.size &&
      cell.y >= token.y &&
      cell.y < token.y + token.size;
    if (covers) {
      const hidden = token.hidden ? ', oculta' : '';
      yield `ficha «${token.label}» (${SIDE_LABELS[token.side].toLowerCase()}, ${CATEGORY_LABELS[token.category].toLowerCase()}${hidden})`;
    }
  }
  for (const light of map.lights) {
    if (light.x === cell.x && light.y === cell.y) {
      yield `luz de ${distanceText(light.brightFeet, unit)} brillante y ${distanceText(light.dimFeet, unit)} tenue`;
    }
  }
  const index = cell.y * map.width + cell.x;
  for (const zone of map.zones) {
    if (zone.cells.includes(index)) {
      yield `zona de ${ZONE_KIND_LABELS[zone.kind].toLowerCase()} «${zone.name}»`;
    }
  }
  const mood = describeAmbience(map, index);
  if (mood) yield `ambiente: ${mood}`;
}
