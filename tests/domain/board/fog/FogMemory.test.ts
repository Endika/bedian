import { describe, expect, test } from 'vitest';
import {
  emptyFog,
  type FogMemory,
  fogCellState,
  fogFromBytes,
  isExplored,
  mergeFog,
  paintFogCells,
} from '../../../../src/domain/board/fog/FogMemory';
import {
  computeVisibility,
  type Visibility,
} from '../../../../src/domain/board/visibility/computeVisibility';
import type { LightLevel } from '../../../../src/domain/board/visibility/lightLevels';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { drawMap, torch } from '../visibility/visibilityFixtures';

/** A visibility whose cells are seen where `seen` says so; the rest is dark. */
const seeing = (seen: readonly number[], cells: number): Visibility => {
  const perceived: LightLevel[] = Array.from({ length: cells }, (_, index) =>
    seen.includes(index) ? 'bright' : 'dark',
  );
  return {
    inSight: perceived.map((level) => level !== 'dark'),
    light: perceived,
    perceived,
    visibleTokens: new Set(),
  };
};

const exploredCells = (memory: FogMemory): number[] =>
  Array.from({ length: memory.width * memory.height }, (_, index) => index).filter((index) =>
    isExplored(memory, index),
  );

describe('emptyFog', () => {
  test('keeps one bit per cell, rounded up to whole bytes', () => {
    expect(emptyFog(8, 1).bits).toEqual(new Uint8Array(1));
    expect(emptyFog(9, 1).bits).toEqual(new Uint8Array(2));
    expect(emptyFog(40, 30).bits).toHaveLength(150);
    expect(emptyFog(5, 3)).toMatchObject({ width: 5, height: 3 });
  });

  test('has explored nothing', () => {
    expect(exploredCells(emptyFog(7, 5))).toEqual([]);
  });
});

describe('isExplored', () => {
  test('reads cell i from bit i % 8 of byte floor(i / 8)', () => {
    const memory: FogMemory = {
      width: 5,
      height: 4,
      bits: Uint8Array.from([0b0000_0100, 0b0000_0001, 0b0000_1000]),
    };
    expect(exploredCells(memory)).toEqual([2, 8, 19]);
  });

  test('tells the highest bit of a byte from the lowest of the next', () => {
    const memory: FogMemory = { width: 8, height: 2, bits: Uint8Array.from([0b1000_0000, 0]) };
    expect(exploredCells(memory)).toEqual([7]);
  });
});

describe('fogFromBytes', () => {
  test('reads the bytes into a memory of its own', () => {
    const bytes = Uint8Array.from([0b0000_0101, 0b0000_0001]);
    const memory = fogFromBytes(3, 3, bytes) as FogMemory;
    expect(memory).toMatchObject({ width: 3, height: 3 });
    expect(exploredCells(memory)).toEqual([0, 2, 8]);
    bytes[0] = 0;
    expect(exploredCells(memory)).toEqual([0, 2, 8]);
  });

  test('refuses a length that is not the one of the size', () => {
    expect(fogFromBytes(3, 3, new Uint8Array(1))).toBeNull();
    expect(fogFromBytes(3, 3, new Uint8Array(3))).toBeNull();
    expect(fogFromBytes(3, 3, new Uint8Array(2))).not.toBeNull();
    expect(fogFromBytes(4, 2, new Uint8Array(2))).toBeNull();
  });

  test('refuses a bit set past the last cell', () => {
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b0000_0010]))).toBeNull();
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b1000_0000]))).toBeNull();
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b0000_0001]))).not.toBeNull();
    expect(fogFromBytes(1, 7, Uint8Array.from([0b0111_1111]))).not.toBeNull();
    expect(fogFromBytes(1, 7, Uint8Array.from([0b1000_0000]))).toBeNull();
  });

  test('lets every bit be set when the size fills the bytes', () => {
    expect(fogFromBytes(4, 4, Uint8Array.from([255, 255]))).not.toBeNull();
  });
});

describe('mergeFog', () => {
  test('adds the cells seen now', () => {
    const merged = mergeFog(emptyFog(4, 3), seeing([1, 9, 11], 12));
    expect(exploredCells(merged)).toEqual([1, 9, 11]);
    expect(merged).toMatchObject({ width: 4, height: 3 });
  });

  test('never forgets what was explored, however far the group goes', () => {
    const first = mergeFog(emptyFog(4, 3), seeing([0, 1, 2], 12));
    const second = mergeFog(first, seeing([9, 10], 12));
    const third = mergeFog(second, seeing([], 12));
    expect(exploredCells(second)).toEqual([0, 1, 2, 9, 10]);
    expect(exploredCells(third)).toEqual([0, 1, 2, 9, 10]);
  });

  test('does not touch the memory it was given', () => {
    const memory = emptyFog(4, 3);
    const merged = mergeFog(memory, seeing([5], 12));
    expect(exploredCells(memory)).toEqual([]);
    expect(merged.bits).not.toBe(memory.bits);
  });

  test('takes a cell that is in sight but dark as unseen', () => {
    const visibility: Visibility = {
      ...seeing([], 4),
      inSight: [true, true, true, true],
      perceived: ['dark', 'dim', 'bright', 'dark'],
    };
    expect(exploredCells(mergeFog(emptyFog(2, 2), visibility))).toEqual([1, 2]);
  });

  test('keeps the unused bits of the last byte clear', () => {
    const merged = mergeFog(emptyFog(3, 3), seeing([0, 1, 2, 3, 4, 5, 6, 7, 8], 9));
    expect(merged.bits).toEqual(Uint8Array.from([255, 1]));
    expect(fogFromBytes(3, 3, merged.bits)).not.toBeNull();
  });

  test('refuses a visibility for a map of another size', () => {
    expect(() => mergeFog(emptyFog(4, 3), seeing([], 11))).toThrow('different sizes');
    expect(() => mergeFog(emptyFog(4, 3), seeing([], 13))).toThrow('different sizes');
  });

  test('remembers what a real walk saw, and the way back looks it up', () => {
    const lookFrom = (x: number) => {
      const cells = Array.from({ length: 4 }, (_, cell) => (cell === x ? 'A' : '.')).join(' ');
      const map = drawMap(['#########', `#${cells}#`, '#########'], { fog: true });
      return computeVisibility(map, [{ tokenId: 'A' }], [torch(x, 0, 5, 0)], srdVision);
    };
    const start = lookFrom(0);
    const memory = mergeFog(emptyFog(4, 1), start);
    expect(exploredCells(memory)).toEqual([0, 1, 2]);
    const end = lookFrom(3);
    expect(fogCellState(memory, end, 0)).toBe('explored');
    expect(fogCellState(memory, end, 3)).toBe('visible');
    expect(exploredCells(mergeFog(memory, end))).toEqual([0, 1, 2, 3]);
  });
});

describe('fogCellState', () => {
  const memory = (): FogMemory => mergeFog(emptyFog(4, 1), seeing([0, 1], 4));

  test('is visible for a cell seen now, explored or not', () => {
    const now = seeing([1, 2], 4);
    expect(fogCellState(memory(), now, 1)).toBe('visible');
    expect(fogCellState(memory(), now, 2)).toBe('visible');
  });

  test('is explored for a remembered cell that is not seen now', () => {
    expect(fogCellState(memory(), seeing([2], 4), 0)).toBe('explored');
  });

  test('is unexplored for a cell never seen', () => {
    expect(fogCellState(memory(), seeing([2], 4), 3)).toBe('unexplored');
  });

  test('does not call a cell in sight but dark visible', () => {
    const visibility: Visibility = { ...seeing([], 4), inSight: [true, true, true, true] };
    expect(fogCellState(memory(), visibility, 0)).toBe('explored');
    expect(fogCellState(memory(), visibility, 3)).toBe('unexplored');
  });

  test('refuses a visibility for a map of another size', () => {
    expect(() => fogCellState(memory(), seeing([], 3), 0)).toThrow('different sizes');
    expect(() => fogCellState(memory(), seeing([], 5), 0)).toThrow('different sizes');
  });
});

describe('paintFogCells', () => {
  const start = paintFogCells(emptyFog(5, 4), [0, 7, 8, 19], true);

  test('remembers the cells asked, in any byte, and leaves the others', () => {
    expect(exploredCells(start)).toStrictEqual([0, 7, 8, 19]);
    expect(exploredCells(paintFogCells(start, [1, 9, 8], true))).toStrictEqual([0, 1, 7, 8, 9, 19]);
  });

  test('forgets only the cells asked, and one that is not remembered stays so', () => {
    expect(exploredCells(paintFogCells(start, [7, 8, 3], false))).toStrictEqual([0, 19]);
  });

  test('does not change the memory it was given, and keeps the size', () => {
    const before = Uint8Array.from(start.bits);
    const next = paintFogCells(start, [0, 7], false);
    expect(start.bits).toStrictEqual(before);
    expect([next.width, next.height]).toStrictEqual([5, 4]);
  });

  test('a list with nothing in it is the same memory', () => {
    expect(paintFogCells(start, [], false).bits).toStrictEqual(start.bits);
  });
});
