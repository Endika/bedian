import { describe, expect, test } from 'vitest';
import {
  cropPortrait,
  MAX_ZOOM,
  PORTRAIT_OPTIONS,
  PORTRAIT_SIDE,
  type PortraitView,
} from '../../../src/application/assets/cropPortrait';

const view = (overrides: Partial<PortraitView> = {}): PortraitView => ({
  width: 1000,
  height: 600,
  centerX: 500,
  centerY: 300,
  zoom: 1,
  ...overrides,
});

describe('the portrait constants', () => {
  test('ask the compression step for 256 px and 60 KB', () => {
    expect(PORTRAIT_SIDE).toBe(256);
    expect(MAX_ZOOM).toBe(8);
    expect(PORTRAIT_OPTIONS).toStrictEqual({ maxSide: 256, targetBytes: 60_000 });
  });
});

describe('cropPortrait', () => {
  test('at zoom 1 takes the largest square, centred where asked', () => {
    expect(cropPortrait(view())).toStrictEqual({
      sourceX: 200,
      sourceY: 0,
      sourceSide: 600,
      size: 256,
    });
  });

  test('keeps the square inside the picture on every edge', () => {
    const base = { zoom: 2 };
    expect(cropPortrait(view({ ...base, centerX: -50, centerY: -50 }))).toMatchObject({
      sourceX: 0,
      sourceY: 0,
    });
    expect(cropPortrait(view({ ...base, centerX: 5000, centerY: 5000 }))).toMatchObject({
      sourceX: 700,
      sourceY: 300,
    });
    expect(cropPortrait(view({ ...base, centerX: 150, centerY: 150 }))).toMatchObject({
      sourceX: 0,
      sourceY: 0,
    });
    expect(cropPortrait(view({ ...base, centerX: 850, centerY: 450 }))).toMatchObject({
      sourceX: 700,
      sourceY: 300,
    });
  });

  test('zoom below 1 never asks for more than the picture holds', () => {
    expect(cropPortrait(view({ zoom: 0.25 }))).toMatchObject({ sourceSide: 600 });
  });

  test('never makes a square of less than one pixel', () => {
    expect(
      cropPortrait(view({ width: 4, height: 4, centerX: 2, centerY: 2, zoom: 8 })),
    ).toMatchObject({
      sourceSide: 1,
    });
    expect(cropPortrait(view({ width: 0.5, height: 0.5, centerX: 0, centerY: 0 }))).toMatchObject({
      sourceSide: 1,
    });
  });

  test('a picture smaller than the output is cut as it is, never stretched in the plan', () => {
    expect(cropPortrait(view({ width: 100, height: 80, centerX: 50, centerY: 40 }))).toStrictEqual({
      sourceX: 10,
      sourceY: 0,
      sourceSide: 80,
      size: 256,
    });
  });

  test.each([['NaN centre x', { centerX: Number.NaN }]])('is null for %s', (_name, overrides) => {
    expect(cropPortrait(view(overrides))).toBeNull();
  });
});
