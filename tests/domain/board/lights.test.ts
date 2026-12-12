import { describe, expect, test } from 'vitest';
import { lightCell } from '../../../src/domain/board/lights';
import { simpleMap } from './mapFixtures';

const base = simpleMap();
const token = {
  ...base.tokens[0],
  id: 'c',
  x: 4,
  y: 3,
  hidden: false,
} as never as (typeof base.tokens)[number];
const light = { ...base.lights[0], x: 0, y: 0, tokenId: null } as (typeof base.lights)[number];
const map = { ...base, tokens: [token], lights: [light] };

describe('lightCell', () => {
  test('is the cell of a fixed light', () => {
    expect(lightCell(map, { ...light, x: 6, y: 2 })).toEqual({ x: 6, y: 2 });
  });

  test('is the top left cell of the token that carries it, whatever the light says', () => {
    expect(lightCell(map, { ...light, tokenId: 'c' })).toEqual({ x: 4, y: 3 });
  });

  test('falls back to its own cell when the token is not there', () => {
    expect(lightCell(map, { ...light, x: 1, y: 1, tokenId: 'gone' })).toEqual({ x: 1, y: 1 });
  });
});
