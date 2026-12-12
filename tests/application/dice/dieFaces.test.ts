import { describe, expect, test } from 'vitest';
import { DIE_SIDES, dieShape, faceOf, isDieSides } from '../../../src/application/dice/dieFaces';
import { dot, sub } from '../../../src/application/dice/vector';

describe.each(DIE_SIDES)('d%i', (sides) => {
  const shape = dieShape(sides);

  test('has one face per value, numbered 1 to the number of sides', () => {
    expect(shape.sides).toBe(sides);
    expect(shape.faces.map((face) => face.value).sort((a, b) => a - b)).toEqual(
      Array.from({ length: sides }, (_, i) => i + 1),
    );
  });

  test('has unit normals that are all different', () => {
    for (const { normal } of shape.faces) {
      expect(Math.hypot(...normal)).toBeCloseTo(1, 9);
    }
    for (const a of shape.faces) {
      for (const b of shape.faces) {
        if (a !== b) expect(dot(a.normal, b.normal)).toBeLessThan(1 - 1e-6);
      }
    }
  });

  test('has faces that are flat and face outwards, all touching a sphere', () => {
    const radius = Math.max(...shape.vertices.map((v) => Math.hypot(...v)));
    for (const face of shape.faces) {
      const reach = face.corners.map((i) => dot(face.normal, shape.vertices[i]!));
      for (const r of reach) expect(r).toBeCloseTo(reach[0]!, 9);
      expect(reach[0]!).toBeGreaterThan(0);
      for (const vertex of shape.vertices) {
        expect(dot(face.normal, vertex)).toBeLessThanOrEqual(reach[0]! + 1e-9);
      }
      expect(radius).toBeGreaterThan(reach[0]! - 1e-9);
    }
  });

  test('has as many corners per face as the die should', () => {
    const corners = { 4: 3, 6: 4, 8: 3, 10: 4, 12: 5, 20: 3 }[sides];
    for (const face of shape.faces) expect(face.corners).toHaveLength(corners as number);
  });

  test('is built once', () => {
    expect(dieShape(sides)).toBe(shape);
  });
});

describe('opposite faces', () => {
  test.each([6, 8, 10, 12, 20] as const)('of a d%i add up to the sides plus one', (sides) => {
    const { faces } = dieShape(sides);
    for (const face of faces) {
      const opposite = faces.find((other) => dot(other.normal, face.normal) < -1 + 1e-6);
      expect(opposite).toBeDefined();
      expect(face.value + (opposite?.value ?? 0)).toBe(sides + 1);
    }
  });
});

describe('the d4', () => {
  const { faces, vertices } = dieShape(4);

  test('is read at the top vertex: the value of a face is the vertex opposite it', () => {
    for (const face of faces) {
      const vertex = vertices[face.value - 1]!;
      expect(face.top[0]).toBeCloseTo(vertex[0] / Math.hypot(...vertex), 9);
      expect(face.top[1]).toBeCloseTo(vertex[1] / Math.hypot(...vertex), 9);
      expect(face.top[2]).toBeCloseTo(vertex[2] / Math.hypot(...vertex), 9);
      expect(face.corners).not.toContain(face.value - 1);
      expect(dot(face.top, face.normal)).toBeCloseTo(-1, 9);
    }
  });
});

describe('every die but the d4', () => {
  test.each([6, 8, 10, 12, 20] as const)('d%i reads the face that points up', (sides) => {
    for (const face of dieShape(sides).faces) expect(face.top).toBe(face.normal);
  });
});

describe('the d10 kites', () => {
  test('are planar to a tight tolerance', () => {
    for (const face of dieShape(10).faces) {
      const [a, b, c, d] = face.corners.map((i) => dieShape(10).vertices[i]!) as [
        readonly [number, number, number],
        readonly [number, number, number],
        readonly [number, number, number],
        readonly [number, number, number],
      ];
      expect(dot(face.normal, sub(d, a))).toBeCloseTo(0, 12);
      expect(dot(face.normal, sub(c, a))).toBeCloseTo(0, 12);
      expect(dot(face.normal, sub(b, a))).toBeCloseTo(0, 12);
    }
  });
});

describe('lookups', () => {
  test('isDieSides accepts the six dice and nothing else', () => {
    for (const sides of DIE_SIDES) expect(isDieSides(sides)).toBe(true);
    for (const sides of [0, 1, 2, 3, 5, 7, 9, 100]) expect(isDieSides(sides)).toBe(false);
  });

  test('faceOf finds a face by value', () => {
    expect(faceOf(dieShape(6), 3)?.value).toBe(3);
    expect(faceOf(dieShape(6), 7)).toBeUndefined();
    expect(faceOf(dieShape(6), 0)).toBeUndefined();
  });
});
