import {
  AMBIENCE_KINDS,
  type AmbienceKind,
  type AmbienceLayer,
  type GridMap,
  MAX_INTENSITY,
  MIN_INTENSITY,
} from '../../../domain/board/GridMap';

export const AMBIENCE_LABELS: Readonly<Record<AmbienceKind, string>> = {
  water: 'Agua que brilla',
  mist: 'Niebla que deriva',
  rain: 'Lluvia',
  dust: 'Polvo en la luz',
};

export const INTENSITY_LABELS: Readonly<Record<number, string>> = {
  1: 'Suave',
  2: 'Media',
  3: 'Intensa',
};

export const INTENSITIES: readonly number[] = [1, 2, 3];

/** The id of the layer that holds the cells of a kind at an intensity: there is one for each pair. */
export const ambienceId = (kind: AmbienceKind, intensity: number): string => `${kind}-${intensity}`;

const isIntensity = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_INTENSITY && value <= MAX_INTENSITY;

/** The square of `brush` by `brush` cells centred on `cell`, cut at the borders of the map, as indices; none when the centre is outside. */
export function brushCells(map: GridMap, cell: { x: number; y: number }, brush: number): number[] {
  const { width, height } = map;
  if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y)) return [];
  if (cell.x < 0 || cell.y < 0 || cell.x >= width || cell.y >= height) return [];
  const reach = (brush - 1) / 2;
  const cells: number[] = [];
  for (let y = Math.max(0, cell.y - reach); y <= Math.min(height - 1, cell.y + reach); y++) {
    for (let x = Math.max(0, cell.x - reach); x <= Math.min(width - 1, cell.x + reach); x++) {
      cells.push(y * width + x);
    }
  }
  return cells;
}

function reshape(
  map: GridMap,
  cells: readonly number[],
  kind: AmbienceKind,
  intensity: number | null,
): GridMap {
  const count = map.width * map.height;
  const wanted = [...new Set(cells)]
    .filter((cell) => Number.isInteger(cell) && cell >= 0 && cell < count)
    .sort((a, b) => a - b);
  if (wanted.length === 0 || !AMBIENCE_KINDS.includes(kind)) return map;
  if (intensity !== null && !isIntensity(intensity)) return map;
  const gone = new Set(wanted);
  let changed = false;
  let found = false;
  const layers: AmbienceLayer[] = [];
  for (const layer of map.ambience) {
    if (layer.kind !== kind) {
      layers.push(layer);
      continue;
    }
    let next = layer.cells;
    if (layer.intensity === intensity) {
      found = true;
      const fresh = wanted.filter((cell) => !layer.cells.includes(cell));
      if (fresh.length > 0) next = [...layer.cells, ...fresh].sort((a, b) => a - b);
    } else if (layer.cells.some((cell) => gone.has(cell))) {
      next = layer.cells.filter((cell) => !gone.has(cell));
    }
    if (next === layer.cells) layers.push(layer);
    else {
      changed = true;
      if (next.length > 0) layers.push({ ...layer, cells: next });
    }
  }
  if (intensity !== null && !found) {
    changed = true;
    layers.push({ id: ambienceId(kind, intensity), kind, intensity, cells: wanted });
  }
  return changed ? { ...map, ambience: layers } : map;
}

/**
 * Puts the cells under `kind` at `intensity`, taking them out of the same kind at any other
 * intensity. The same map when they are all there already, or when the kind or the intensity is not valid.
 */
export const paintAmbience = (
  map: GridMap,
  cells: readonly number[],
  kind: AmbienceKind,
  intensity: number,
): GridMap => reshape(map, cells, kind, intensity);

/** Takes the cells out of `kind` at any intensity; a layer left with none goes. The same map when none was in it. */
export const eraseAmbience = (
  map: GridMap,
  cells: readonly number[],
  kind: AmbienceKind,
): GridMap => reshape(map, cells, kind, null);

/** What the cell has, in words for people who cannot see it: nothing, or each kind with its strength. */
export function describeAmbience(map: GridMap, index: number): string {
  const found = map.ambience
    .filter((layer) => layer.cells.includes(index))
    .map(
      (layer) =>
        `${AMBIENCE_LABELS[layer.kind].toLowerCase()} (${(INTENSITY_LABELS[layer.intensity] as string).toLowerCase()})`,
    );
  return found.join(', ');
}
