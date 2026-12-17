import { emptyEdges, horizontalCount, verticalCount } from '../../../src/domain/board/edges';
import {
  AMBIENCE_KINDS,
  AMBIENT_LIGHTS,
  type AmbienceLayer,
  type AmbientLight,
  DIAGONALS,
  type Diagonal,
  type DoorState,
  type Edge,
  type GridMap,
  type Light,
  MATERIALS,
  type MapToken,
  type Material,
  type Terrain,
  type Zone,
} from '../../../src/domain/board/GridMap';
import type { Rng } from '../../../src/domain/shared/Rng';
import { seededRng } from '../../../src/domain/shared/seededRng';

export const ASSET_ID = '9b2f1c52-3d4e-4f60-8a71-0c5d6e7f8091';

/** A valid map of 10 by 8 with one of everything. */
export function simpleMap(overrides: Partial<GridMap> = {}): GridMap {
  const edges = emptyEdges(10, 8);
  const horizontal = [...edges.horizontal];
  horizontal[3] = { kind: 'wall' };
  horizontal[15] = { kind: 'door', state: 'locked' };
  const terrain: Terrain[] = Array.from({ length: 80 }, () => 'normal');
  terrain[12] = 'water';
  const floor: (Material | null)[] = Array.from({ length: 80 }, () => null);
  floor[12] = 'shallow';
  floor[13] = 'grass';
  return {
    width: 10,
    height: 8,
    cellFeet: 5,
    grid: { cellPx: 70, offsetX: 12, offsetY: 3 },
    gridShown: true,
    wallsShown: true,
    edges: { horizontal, vertical: edges.vertical },
    terrain,
    diagonals: Array.from({ length: 80 }, (): Diagonal => 'none'),
    floor,
    zones: [
      { id: 'z1', kind: 'trap', name: 'Dardos', dc: 13, skillId: 'perception', cells: [4, 5] },
    ],
    lights: [
      {
        id: 'l1',
        x: 2,
        y: 2,
        brightFeet: 20,
        dimFeet: 20,
        color: '#ffcc66',
        flicker: 'torch',
        tokenId: 't1',
      },
    ],
    tokens: [
      {
        id: 't1',
        x: 1,
        y: 1,
        size: 1,
        category: 'medium',
        label: 'Aldara',
        kind: 'player',
        side: 'party',
        hidden: false,
        monsterId: null,
        ownerId: 'u1',
      },
    ],
    ambience: [
      { id: 'water-2', kind: 'water', intensity: 2, cells: [10, 11, 12] },
      { id: 'mist-1', kind: 'mist', intensity: 1, cells: [11, 16] },
    ],
    background: { assetId: ASSET_ID },
    ambientLight: 'dim',
    fog: true,
    ...overrides,
  };
}

const DOORS: readonly DoorState[] = ['closed', 'open', 'locked'];
const FLOORS: readonly (Material | null)[] = [null, ...MATERIALS];
const TERRAINS: readonly Terrain[] = ['normal', 'difficult', 'water', 'impassable'];

function randomEdge(rng: Rng): Edge {
  const state = DOORS[rng.nextInt(0, 2)] as DoorState;
  const pick = rng.nextInt(0, 8);
  if (pick === 0) return { kind: 'wall' };
  if (pick === 1) return { kind: 'window' };
  if (pick === 2) return { kind: 'door', state };
  if (pick === 3) return { kind: 'secretDoor', state };
  return { kind: 'none' };
}

const hex = (rng: Rng): string => rng.nextInt(0, 255).toString(16).padStart(2, '0');

/** A valid map of random size and contents; the same seed gives the same map. */
export function randomMap(seed: number): GridMap {
  const rng = seededRng(seed);
  const width = rng.nextInt(5, 60);
  const height = rng.nextInt(5, 60);
  const cellCount = width * height;
  const tokens: MapToken[] = [];
  const taken = new Set<number>();
  for (let attempt = 0; attempt < 12; attempt++) {
    const size = rng.nextInt(1, 2);
    const x = rng.nextInt(0, width - size);
    const y = rng.nextInt(0, height - size);
    const footprint = [0, 1, 2, 3]
      .slice(0, size * size)
      .map((n) => (y + (n >> 1)) * width + x + (n & 1));
    if (footprint.some((cell) => taken.has(cell))) continue;
    for (const cell of footprint) taken.add(cell);
    tokens.push({
      id: `token-${attempt}`,
      x,
      y,
      size,
      category: size === 1 ? 'small' : 'large',
      label: `Ficha ${attempt}`,
      kind: (['player', 'npc', 'monster'] as const)[rng.nextInt(0, 2)] as MapToken['kind'],
      side: (['party', 'foe', 'neutral', 'ambient'] as const)[
        rng.nextInt(0, 3)
      ] as MapToken['side'],
      hidden: rng.nextInt(0, 1) === 0,
      monsterId: attempt % 2 === 0 ? null : 'goblin',
      ownerId: rng.nextInt(0, 1) === 0 ? null : `user-${rng.nextInt(1, 3)}`,
    });
  }
  const zones: Zone[] = Array.from({ length: rng.nextInt(0, 4) }, (_, index) => {
    const cells = new Set<number>();
    for (let n = rng.nextInt(1, 8); n > 0; n--) cells.add(rng.nextInt(0, cellCount - 1));
    return {
      id: `zone-${index}`,
      kind: (['trap', 'secret', 'trigger', 'area'] as const)[rng.nextInt(0, 3)] as Zone['kind'],
      name: `Zona ${index}`,
      dc: rng.nextInt(0, 1) === 0 ? null : rng.nextInt(1, 30),
      skillId: rng.nextInt(0, 1) === 0 ? null : 'perception',
      cells: [...cells].sort((a, b) => a - b),
    };
  });
  const lights: Light[] = Array.from({ length: rng.nextInt(0, 4) }, (_, index) => ({
    id: `light-${index}`,
    x: rng.nextInt(0, width - 1),
    y: rng.nextInt(0, height - 1),
    brightFeet: rng.nextInt(0, 60),
    dimFeet: rng.nextInt(1, 60),
    color: `#${hex(rng)}${hex(rng)}${hex(rng)}`,
    flicker: (['none', 'torch', 'magic'] as const)[rng.nextInt(0, 2)] as Light['flicker'],
    tokenId: tokens.length > 0 && rng.nextInt(0, 1) === 0 ? (tokens[0] as MapToken).id : null,
  }));
  const cellPx = rng.nextInt(8, 512);
  return {
    width,
    height,
    cellFeet: 5,
    grid: { cellPx, offsetX: rng.nextInt(0, cellPx - 1), offsetY: rng.nextInt(0, cellPx - 1) },
    edges: {
      horizontal: Array.from({ length: horizontalCount(width, height) }, () => randomEdge(rng)),
      vertical: Array.from({ length: verticalCount(width, height) }, () => randomEdge(rng)),
    },
    terrain: Array.from({ length: cellCount }, () => TERRAINS[rng.nextInt(0, 3)] as Terrain),
    diagonals: Array.from(
      { length: cellCount },
      () => DIAGONALS[rng.nextInt(0, DIAGONALS.length - 1)] as Diagonal,
    ),
    floor: Array.from(
      { length: cellCount },
      () => FLOORS[rng.nextInt(0, MATERIALS.length)] as Material | null,
    ),
    zones,
    lights,
    tokens,
    ambience: AMBIENCE_KINDS.flatMap((kind, index): AmbienceLayer[] => {
      const cells = Array.from({ length: cellCount }, (_, cell) => cell).filter(
        () => rng.nextInt(0, 3) === 0,
      );
      return cells.length === 0
        ? []
        : [{ id: `${kind}-${index}`, kind, intensity: rng.nextInt(1, 3), cells }];
    }),
    background:
      rng.nextInt(0, 1) === 0
        ? null
        : { assetId: `00000000-0000-4000-8000-${String(seed).padStart(12, '0')}` },
    ambientLight: AMBIENT_LIGHTS[rng.nextInt(0, 2)] as AmbientLight,
    fog: rng.nextInt(0, 1) === 0,
    gridShown: rng.nextInt(0, 1) === 0,
    wallsShown: rng.nextInt(0, 1) === 0,
  };
}
