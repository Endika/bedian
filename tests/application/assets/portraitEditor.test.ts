import { describe, expect, test } from 'vitest';
import {
  previewOf,
  START_CONTROLS,
  ZOOM_STEP,
} from '../../../src/application/assets/portraitEditor';

describe('the controls of the portrait editor', () => {
  test('start with the picture whole and centred', () => {
    expect(START_CONTROLS).toStrictEqual({ zoom: 1, x: 50, y: 50 });
    expect(ZOOM_STEP).toBe(0.1);
  });
});

describe('the preview of a portrait', () => {
  test('shows the largest square of a wide picture through a window of the given size', () => {
    const preview = previewOf({ width: 800, height: 400 }, START_CONTROLS, 100);
    expect(preview).toStrictEqual({
      crop: { sourceX: 200, sourceY: 0, sourceSide: 400, size: 256 },
      backgroundSize: '200px 100px',
      backgroundPosition: '-50px 0px',
    });
  });

  test('scales the picture up as the zoom grows, keeping the centre', () => {
    const preview = previewOf({ width: 800, height: 400 }, { zoom: 2, x: 50, y: 50 }, 100);
    expect(preview?.crop).toStrictEqual({ sourceX: 300, sourceY: 100, sourceSide: 200, size: 256 });
    expect(preview?.backgroundSize).toBe('400px 200px');
    expect(preview?.backgroundPosition).toBe('-150px -50px');
  });

  test('is nothing for a picture with no size', () => {
    expect(previewOf({ width: 0, height: 400 }, START_CONTROLS, 100)).toBeNull();
  });
});
