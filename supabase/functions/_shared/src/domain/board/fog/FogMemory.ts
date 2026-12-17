// Generated from src/domain/board/fog/FogMemory.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Visibility } from '../visibility/computeVisibility.ts';

/**
 * The cells a group has ever seen, one bit each by `y * width + x`: cell `i` is bit `i % 8` of byte
 * `floor(i / 8)`, and the unused bits of the last byte stay clear. Never mutate `bits`.
 */
export type FogMemory = { width: number; height: number; bits: Uint8Array };

/** How to paint a cell: black, remembered but greyed with no creatures, or seen now. */
export type FogCellState = 'unexplored' | 'explored' | 'visible';

const byteCount = (cells: number): number => Math.ceil(cells / 8);

export const emptyFog = (width: number, height: number): FogMemory => ({
  width,
  height,
  bits: new Uint8Array(byteCount(width * height)),
});

/**
 * The memory read from its bytes, or null when they are not exactly what a memory of that size
 * keeps: a wrong length, or a bit set past the last cell.
 */
export function fogFromBytes(width: number, height: number, bytes: Uint8Array): FogMemory | null {
  const cells = width * height;
  if (bytes.length !== byteCount(cells)) return null;
  const spare = cells % 8;
  if (spare !== 0 && (bytes[bytes.length - 1] as number) >> spare !== 0) return null;
  return { width, height, bits: Uint8Array.from(bytes) };
}

export const isExplored = (memory: FogMemory, index: number): boolean =>
  ((memory.bits[index >> 3] as number) >> (index & 7)) % 2 === 1;

/** A cell the group makes out now: in sight and lit enough for someone to see it. */
const isSeen = (visibility: Visibility, index: number): boolean =>
  visibility.perceived[index] !== 'dark';

function assertSameSize(memory: FogMemory, visibility: Visibility): void {
  if (visibility.perceived.length !== memory.width * memory.height) {
    throw new Error('The visibility and the fog memory are for maps of different sizes.');
  }
}

/** The memory with every cell seen now added. It only ever adds: nothing is forgotten. */
export function mergeFog(memory: FogMemory, visibility: Visibility): FogMemory {
  assertSameSize(memory, visibility);
  const bits = Uint8Array.from(memory.bits);
  for (let index = 0; index < visibility.perceived.length; index++) {
    if (isSeen(visibility, index))
      bits[index >> 3] = (bits[index >> 3] as number) | (1 << (index & 7));
  }
  return { ...memory, bits };
}

export function fogCellState(
  memory: FogMemory,
  visibility: Visibility,
  index: number,
): FogCellState {
  assertSameSize(memory, visibility);
  if (isSeen(visibility, index)) return 'visible';
  return isExplored(memory, index) ? 'explored' : 'unexplored';
}

/**
 * The memory with the given cells remembered (`explored`) or forgotten, whichever is asked; the others
 * keep their bit. The game master's brush is the only thing that forgets.
 */
export function paintFogCells(
  memory: FogMemory,
  indices: readonly number[],
  explored: boolean,
): FogMemory {
  const bits = Uint8Array.from(memory.bits);
  for (const index of indices) {
    const mask = 1 << (index & 7);
    bits[index >> 3] = explored
      ? (bits[index >> 3] as number) | mask
      : (bits[index >> 3] as number) & ~mask;
  }
  return { ...memory, bits };
}
