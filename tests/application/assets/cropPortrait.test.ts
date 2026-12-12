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
    expect(PORTRAIT_OPTIONS).toStrictEqual({ maxSide: 256, targetBytes: 61_440 });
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

  test('uses the shorter side whichever way the picture is turned', () => {
    expect(
      cropPortrait(view({ width: 600, height: 1000, centerX: 300, centerY: 500 })),
    ).toStrictEqual({
      sourceX: 0,
      sourceY: 200,
      sourceSide: 600,
      size: 256,
    });
  });

  test('zooming in shrinks the square and follows the centre', () => {
    expect(cropPortrait(view({ zoom: 2, centerX: 400, centerY: 250 }))).toStrictEqual({
      sourceX: 250,
      sourceY: 100,
      sourceSide: 300,
      size: 256,
    });
  });

  test('rounds the origin and floors the side to whole pixels', () => {
    const crop = cropPortrait(view({ zoom: 3, centerX: 400.4, centerY: 300.6 }));
    expect(crop).toStrictEqual({ sourceX: 300, sourceY: 201, sourceSide: 200, size: 256 });
    expect(
      cropPortrait(view({ width: 101, height: 101, centerX: 50, centerY: 50, zoom: 2 })),
    ).toStrictEqual({
      sourceX: 25,
      sourceY: 25,
      sourceSide: 50,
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

  test('a centre one pixel inside the limit is not moved', () => {
    expect(cropPortrait(view({ zoom: 2, centerX: 849, centerY: 449 }))).toMatchObject({
      sourceX: 699,
      sourceY: 299,
    });
    expect(cropPortrait(view({ zoom: 2, centerX: 151, centerY: 151 }))).toMatchObject({
      sourceX: 1,
      sourceY: 1,
    });
    expect(cropPortrait(view({ zoom: 2, centerX: 850, centerY: 450 }))).toMatchObject({
      sourceX: 700,
      sourceY: 300,
    });
  });

  test('zoom below 1 never asks for more than the picture holds', () => {
    expect(cropPortrait(view({ zoom: 0.25 }))).toMatchObject({ sourceSide: 600 });
  });

  test('zoom is capped at the maximum', () => {
    expect(cropPortrait(view({ zoom: MAX_ZOOM }))).toMatchObject({ sourceSide: 75 });
    expect(cropPortrait(view({ zoom: 1000 }))).toMatchObject({ sourceSide: 75 });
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

  test.each([
    ['zero width', { width: 0 }],
    ['negative height', { height: -1 }],
    ['infinite width', { width: Number.POSITIVE_INFINITY }],
    ['NaN height', { height: Number.NaN }],
    ['zero zoom', { zoom: 0 }],
    ['negative zoom', { zoom: -2 }],
    ['NaN zoom', { zoom: Number.NaN }],
    ['infinite zoom', { zoom: Number.POSITIVE_INFINITY }],
    ['NaN centre x', { centerX: Number.NaN }],
    ['infinite centre y', { centerY: Number.POSITIVE_INFINITY }],
    ['infinite centre x', { centerX: Number.NEGATIVE_INFINITY }],
    ['NaN centre y', { centerY: Number.NaN }],
  ])('is null for %s', (_name, overrides) => {
    expect(cropPortrait(view(overrides))).toBeNull();
  });
});
