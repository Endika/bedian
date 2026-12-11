import { emptyEdges } from '../../../../src/domain/board/edges';
import type { Edge, GridMap } from '../../../../src/domain/board/GridMap';
import type { Rng } from '../../../../src/domain/shared/Rng';
import { seededRng } from '../../../../src/domain/shared/seededRng';
import { openMap } from '../moveFixtures';

const BLOCKING: readonly Edge[] = [
  { kind: 'wall' },
  { kind: 'door', state: 'closed' },
  { kind: 'door', state: 'locked' },
  { kind: 'secretDoor', state: 'closed' },
  { kind: 'secretDoor', state: 'open' },
];
const SEE_THROUGH: readonly Edge[] = [
  { kind: 'window' },
  { kind: 'door', state: 'open' },
  { kind: 'none' },
];

/** A map of 5 to 14 cells a side whose borders block sight with a chance that depends on the seed, from sparse to dense. */
export function randomSightMap(seed: number): GridMap {
  const rng: Rng = seededRng(seed);
  const width = rng.nextInt(5, 14);
  const height = rng.nextInt(5, 14);
  const percent = [3, 8, 15, 30][seed % 4] as number;
  const edge = (): Edge =>
    rng.nextInt(1, 100) <= percent
      ? (BLOCKING[rng.nextInt(0, BLOCKING.length - 1)] as Edge)
      : (SEE_THROUGH[rng.nextInt(0, SEE_THROUGH.length - 1)] as Edge);
  const { horizontal, vertical } = emptyEdges(width, height);
  return {
    ...openMap(width, height),
    edges: { horizontal: horizontal.map(edge), vertical: vertical.map(edge) },
  };
}
