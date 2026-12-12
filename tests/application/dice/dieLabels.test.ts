import { describe, expect, test } from 'vitest';
import { DIE_SIDES } from '../../../src/application/dice/dieFaces';
import { faceLayouts, labelText } from '../../../src/application/dice/dieLabels';

describe('labelText', () => {
  test('writes the value on an ordinary die', () => {
    expect(labelText(1, 'number')).toBe('1');
    expect(labelText(10, 'number')).toBe('10');
    expect(labelText(20, 'number')).toBe('20');
  });

  test('writes 00 to 90 on the tens die, with face 10 as 00', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => labelText(v, 'tens'))).toEqual([
      '10',
      '20',
      '30',
      '40',
      '50',
      '60',
      '70',
      '80',
      '90',
      '00',
    ]);
  });

  test('writes 0 to 9 on the units die, with face 10 as 0', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => labelText(v, 'units'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '0',
    ]);
  });
});

describe.each(DIE_SIDES)('the layout of a d%i', (sides) => {
  test('has one cell per face, in the order of the faces, fitted inside the cell', () => {
    const layouts = faceLayouts(sides, 'number');
    expect(layouts.map((l) => l.value).sort((a, b) => a - b)).toEqual(
      Array.from({ length: sides }, (_, i) => i + 1),
    );
    for (const layout of layouts) {
      const radii = layout.corners.map(([x, y]) => Math.hypot(x, y));
      expect(Math.max(...radii)).toBeCloseTo(0.95, 9);
      for (const [x, y] of layout.corners) {
        expect(Math.abs(x)).toBeLessThanOrEqual(0.95 + 1e-9);
        expect(Math.abs(y)).toBeLessThanOrEqual(0.95 + 1e-9);
      }
    }
  });

  test('puts the first corner straight up, so the text reads upright towards it', () => {
    const layouts = faceLayouts(sides, 'number');
    for (const layout of layouts) {
      const [x, y] = layout.corners[0] as readonly [number, number];
      expect(x).toBeCloseTo(0, 9);
      expect(y).toBeGreaterThan(0);
    }
  });
});

describe('the numbers', () => {
  test('are one per face, in the middle, upright, except on the d4', () => {
    for (const sides of [6, 8, 10, 12, 20] as const) {
      for (const layout of faceLayouts(sides, 'number')) {
        expect(layout.labels).toEqual([{ text: String(layout.value), x: 0, y: 0, angle: 0 }]);
      }
    }
  });

  test('follow the variant on a d10', () => {
    const tens = faceLayouts(10, 'tens').map((l) => [l.value, l.labels[0]?.text]);
    expect(tens).toContainEqual([10, '00']);
    expect(tens).toContainEqual([1, '10']);
    const units = faceLayouts(10, 'units').map((l) => [l.value, l.labels[0]?.text]);
    expect(units).toContainEqual([10, '0']);
    expect(units).toContainEqual([9, '9']);
  });
});

describe('the d4', () => {
  test('has three numbers on each face: those of its three vertices, never its own value', () => {
    const layouts = faceLayouts(4, 'number');
    for (const layout of layouts) {
      expect(layout.labels).toHaveLength(3);
      expect(layout.labels.map((l) => Number(l.text)).sort()).toEqual(
        [1, 2, 3, 4].filter((n) => n !== layout.value),
      );
    }
  });

  test('puts each number near its vertex, pulled in a little, with its head to the vertex', () => {
    const layouts = faceLayouts(4, 'number');
    for (const layout of layouts) {
      layout.labels.forEach((label, index) => {
        const [cx, cy] = layout.corners[index] as readonly [number, number];
        expect(label.x).toBeCloseTo(cx * 0.62, 12);
        expect(label.y).toBeCloseTo(cy * 0.62, 12);
        expect(label.angle).toBeCloseTo(Math.atan2(cx, cy), 12);
      });
    }
  });

  test('tilts the numbers that are not at the top of the face', () => {
    const layouts = faceLayouts(4, 'number');
    const angles = layouts.flatMap((l) => l.labels.map((label) => label.angle));
    expect(angles.some((a) => Math.abs(a) > 1)).toBe(true);
  });
});
