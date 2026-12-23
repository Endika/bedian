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
import type { Visibility } from '../../../../src/domain/board/visibility/computeVisibility';
import type { LightLevel } from '../../../../src/domain/board/visibility/lightLevels';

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

  test('refuses a bit set past the last cell', () => {
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b0000_0010]))).toBeNull();
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b1000_0000]))).toBeNull();
    expect(fogFromBytes(3, 3, Uint8Array.from([0, 0b0000_0001]))).not.toBeNull();
    expect(fogFromBytes(1, 7, Uint8Array.from([0b0111_1111]))).not.toBeNull();
    expect(fogFromBytes(1, 7, Uint8Array.from([0b1000_0000]))).toBeNull();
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

  test('keeps the unused bits of the last byte clear', () => {
    const merged = mergeFog(emptyFog(3, 3), seeing([0, 1, 2, 3, 4, 5, 6, 7, 8], 9));
    expect(merged.bits).toEqual(Uint8Array.from([255, 1]));
    expect(fogFromBytes(3, 3, merged.bits)).not.toBeNull();
  });

  test('refuses a visibility for a map of another size', () => {
    expect(() => mergeFog(emptyFog(4, 3), seeing([], 11))).toThrow('different sizes');
    expect(() => mergeFog(emptyFog(4, 3), seeing([], 13))).toThrow('different sizes');
  });
});

describe('fogCellState', () => {
  const memory = (): FogMemory => mergeFog(emptyFog(4, 1), seeing([0, 1], 4));

  test('is visible for a cell seen now, explored or not', () => {
    const now = seeing([1, 2], 4);
    expect(fogCellState(memory(), now, 1)).toBe('visible');
    expect(fogCellState(memory(), now, 2)).toBe('visible');
  });

  test('is unexplored for a cell never seen', () => {
    expect(fogCellState(memory(), seeing([2], 4), 3)).toBe('unexplored');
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
});
