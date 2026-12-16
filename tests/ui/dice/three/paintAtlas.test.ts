import { describe, expect, test } from 'vitest';
import { DIE_SIDES } from '../../../../src/application/dice/dieFaces';
import { faceLayouts } from '../../../../src/application/dice/dieLabels';
import { ATLAS_SIZE, atlasColumns, paintAtlas } from '../../../../src/ui/dice/three/paintAtlas';
import { recordingPaint } from '../../../fakes/recordingPaint';

const PAINT = { body: '#e8dcc0', ink: '#2b2217' };

describe('atlasColumns', () => {
  test('is the side of the smallest square grid that holds the faces', () => {
    expect([4, 6, 8, 10, 12, 20].map(atlasColumns)).toEqual([2, 3, 3, 4, 4, 5]);
    expect(atlasColumns(9)).toBe(3);
    expect(atlasColumns(10)).toBe(4);
  });

  test('keeps the atlas at 512 pixels', () => {
    expect(ATLAS_SIZE).toBe(512);
  });
});

describe('paintAtlas', () => {
  test('paints with the body and the ink it is given', () => {
    const { paint, calls } = recordingPaint();
    paintAtlas(paint, 6, faceLayouts(6, 'number'), { body: '#b3262e', ink: '#fffaf0' });
    expect(calls[0]).toEqual(['fillRect', 0, 0, 512, 512, '#b3262e']);
    expect(paint.fillStyle).toBe('#fffaf0');
  });

  test('fills the body colour first, then draws the numbers in ink', () => {
    const { paint, calls } = recordingPaint();
    paintAtlas(paint, 6, faceLayouts(6, 'number'), PAINT);
    expect(calls[0]).toEqual(['fillRect', 0, 0, 512, 512, '#e8dcc0']);
    expect(paint.fillStyle).toBe('#2b2217');
    expect(paint.textAlign).toBe('center');
    expect(paint.textBaseline).toBe('middle');
  });

  test('draws every number once, each in its own cell and between save and restore', () => {
    const { paint, calls } = recordingPaint();
    const layouts = faceLayouts(6, 'number');
    paintAtlas(paint, 6, layouts, PAINT);
    const texts = calls.filter((c) => c[0] === 'fillText');
    expect(texts.map((c) => c[1]).sort()).toEqual(['1', '2', '3', '4', '5', '6']);
    for (const call of texts) expect(call.slice(2)).toEqual([0, 0]);
    const translates = calls.filter((c) => c[0] === 'translate');
    const cell = 512 / 3;
    expect(translates.map((c) => [c[1], c[2]])).toEqual(
      layouts.map((_, i) => [((i % 3) + 0.5) * cell, (Math.floor(i / 3) + 0.5) * cell]),
    );
    expect(calls.filter((c) => c[0] === 'save')).toHaveLength(6);
    expect(calls.filter((c) => c[0] === 'restore')).toHaveLength(6);
    expect(calls.filter((c) => c[0] === 'rotate').every((c) => c[1] === 0)).toBe(true);
  });

  test('moves a label off the middle up and to the right as the layout says (y is up)', () => {
    const { paint, calls } = recordingPaint();
    paintAtlas(
      paint,
      4,
      [
        { value: 1, corners: [], labels: [{ text: '3', x: 0.5, y: 0.5, angle: 1 }] },
        ...faceLayouts(4, 'number').slice(1),
      ],
      PAINT,
    );
    const cell = 512 / 2;
    expect(calls[1]).toEqual(['save']);
    expect(calls[2]).toEqual([
      'translate',
      0.5 * cell + 0.5 * (cell / 2),
      0.5 * cell - 0.5 * (cell / 2),
    ]);
    expect(calls[3]).toEqual(['rotate', 1]);
  });

  test('sizes the digits by the die and the cell', () => {
    const sizes = Object.fromEntries(
      DIE_SIDES.map((sides) => {
        const { paint } = recordingPaint();
        paintAtlas(paint, sides, faceLayouts(sides, 'number'), PAINT);
        return [sides, paint.font];
      }),
    );
    expect(sizes[4]).toBe("700 67px Cinzel, Georgia, 'Times New Roman', serif");
    expect(sizes[6]).toBe("700 85px Cinzel, Georgia, 'Times New Roman', serif");
    expect(sizes[8]).toBe("700 58px Cinzel, Georgia, 'Times New Roman', serif");
    expect(sizes[10]).toBe("700 38px Cinzel, Georgia, 'Times New Roman', serif");
    expect(sizes[12]).toBe("700 44px Cinzel, Georgia, 'Times New Roman', serif");
    expect(sizes[20]).toBe("700 41px Cinzel, Georgia, 'Times New Roman', serif");
  });
});
