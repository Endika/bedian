import { type Cell, horizontalIndex, verticalIndex } from '../../../domain/board/edges';
import type { Edge, GridMap, Terrain } from '../../../domain/board/GridMap';

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

function countEdges(map: GridMap, match: (edge: Edge) => boolean): number {
  return [...map.edges.horizontal, ...map.edges.vertical].filter(match).length;
}

function countTerrain(map: GridMap, terrain: Terrain): number {
  return map.terrain.filter((cell) => cell === terrain).length;
}

/** What the map holds, in words, for those who cannot see the canvas: «12 muros, 2 puertas…». */
export function describeMap(map: GridMap): string {
  const kind = (wanted: Edge['kind']) => countEdges(map, (edge) => edge.kind === wanted);
  const parts: string[] = [];
  const add = (count: number, one: string, many: string) => {
    if (count > 0) parts.push(plural(count, one, many));
  };
  add(kind('wall'), 'muro', 'muros');
  add(kind('door'), 'puerta', 'puertas');
  add(kind('window'), 'ventana', 'ventanas');
  add(kind('secretDoor'), 'puerta secreta', 'puertas secretas');
  add(countTerrain(map, 'difficult'), 'casilla de terreno difícil', 'casillas de terreno difícil');
  add(countTerrain(map, 'water'), 'casilla de agua', 'casillas de agua');
  add(countTerrain(map, 'impassable'), 'casilla intransitable', 'casillas intransitables');

  const size = `Mapa de ${map.width} por ${map.height} casillas`;
  const content = parts.length > 0 ? parts.join(', ') : 'sin muros, puertas ni terreno todavía';
  return `${size}: ${content}. Niebla ${map.fog ? 'activada' : 'desactivada'}.`;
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

/** One cell in words: where it is, its terrain and what lies on each of its sides, for the cursor to be heard. */
export function describeCell(map: GridMap, cell: Cell): string {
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
  const terrain = TERRAIN_WORDS[map.terrain[cell.y * width + cell.x] as Terrain];
  return `columna ${cell.x + 1}, fila ${cell.y + 1}: ${terrain}; ${found.length > 0 ? found.join(', ') : 'sin bordes'}`;
}
