import { describe, expect, test } from 'vitest';
import { decodeFog, encodeFog } from '../../../src/application/board/fogCodec';
import { emptyFog, type FogMemory, fogFromBytes } from '../../../src/domain/board/fog/FogMemory';

const random = (width: number, height: number, seed: number): FogMemory => {
  let state = seed;
  const bytes = Uint8Array.from({ length: Math.ceil((width * height) / 8) }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 24;
  });
  const spare = (width * height) % 8;
  if (spare !== 0)
    bytes[bytes.length - 1] = (bytes[bytes.length - 1] as number) & ((1 << spare) - 1);
  return fogFromBytes(width, height, bytes) as FogMemory;
};

describe('encodeFog', () => {
  test('writes base64 of the bytes', () => {
    const memory = fogFromBytes(8, 3, Uint8Array.from([0xff, 0x00, 0xab])) as FogMemory;
    expect(encodeFog(memory)).toBe('/wCr');
    expect(encodeFog(emptyFog(8, 1))).toBe('AA==');
  });

  test('takes 200 characters for 150 bytes of a 40x30 map', () => {
    expect(encodeFog(emptyFog(40, 30))).toBe('A'.repeat(200));
  });
});

describe('decodeFog', () => {
  test('round-trips a memory of any size', () => {
    for (let n = 0; n < 60; n++) {
      const width = 1 + (n % 11);
      const height = 1 + ((n * 7) % 13);
      const memory = random(width, height, n);
      expect(decodeFog(encodeFog(memory), width, height)).toEqual(memory);
    }
    const full = random(40, 30, 99);
    expect(decodeFog(encodeFog(full), 40, 30)).toEqual(full);
  });

  test('round-trips an empty and a full memory', () => {
    expect(decodeFog(encodeFog(emptyFog(40, 30)), 40, 30)).toEqual(emptyFog(40, 30));
    const full = fogFromBytes(2, 4, Uint8Array.from([255])) as FogMemory;
    expect(decodeFog('/w==', 2, 4)).toEqual(full);
  });

  test('refuses text that is not base64', () => {
    expect(decodeFog('not base64!', 8, 1)).toBeNull();
    expect(decodeFog('A', 8, 1)).toBeNull();
    expect(decodeFog('', 8, 1)).toBeNull();
  });

  test('refuses text of the wrong length for the size', () => {
    expect(decodeFog('AAA=', 8, 1)).toBeNull();
    expect(decodeFog('AA==', 9, 1)).toBeNull();
    expect(decodeFog('AA==', 8, 1)).not.toBeNull();
    expect(decodeFog(encodeFog(emptyFog(40, 30)), 40, 29)).toBeNull();
    expect(decodeFog(encodeFog(emptyFog(40, 30)), 48, 25)).not.toBeNull();
    expect(decodeFog(encodeFog(emptyFog(40, 30)), 41, 30)).toBeNull();
  });

  test('refuses base64 that is not the canonical writing', () => {
    expect(decodeFog('AB==', 8, 1)).toBeNull();
    expect(decodeFog('AA', 8, 1)).toBeNull();
    expect(decodeFog(' AA==', 8, 1)).toBeNull();
    expect(decodeFog('AA==\n', 8, 1)).toBeNull();
  });

  test('refuses a bit set past the last cell', () => {
    expect(decodeFog('gA==', 7, 1)).toBeNull();
    expect(decodeFog('fw==', 7, 1)).not.toBeNull();
  });
});
