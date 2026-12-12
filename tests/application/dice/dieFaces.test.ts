import { describe, expect, test } from 'vitest';
import {
  DIE_SIDES,
  type DieSides,
  dieShape,
  faceOf,
  isDieSides,
} from '../../../src/application/dice/dieFaces';
import { cross, dot, sub, type Vec3 } from '../../../src/application/dice/vector';

const GEOMETRY: Record<DieSides, { vertices: Vec3[]; faces: [number, Vec3, number[]][] }> = {
  4: {
    vertices: [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ],
    faces: [
      [1, [-0.57735, -0.57735, -0.57735], [2, 1, 3]],
      [2, [-0.57735, 0.57735, 0.57735], [3, 0, 2]],
      [3, [0.57735, -0.57735, 0.57735], [1, 0, 3]],
      [4, [0.57735, 0.57735, -0.57735], [2, 0, 1]],
    ],
  },
  6: {
    vertices: [
      [-1, -1, -1],
      [-1, -1, 1],
      [-1, 1, -1],
      [-1, 1, 1],
      [1, -1, -1],
      [1, -1, 1],
      [1, 1, -1],
      [1, 1, 1],
    ],
    faces: [
      [1, [1, 0, 0], [5, 4, 6, 7]],
      [6, [-1, 0, 0], [2, 0, 1, 3]],
      [2, [0, 1, 0], [6, 2, 3, 7]],
      [5, [0, -1, 0], [1, 0, 4, 5]],
      [3, [0, 0, 1], [3, 1, 5, 7]],
      [4, [0, 0, -1], [4, 0, 2, 6]],
    ],
  },
  8: {
    vertices: [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ],
    faces: [
      [1, [-0.57735, -0.57735, -0.57735], [3, 1, 5]],
      [2, [-0.57735, -0.57735, 0.57735], [4, 1, 3]],
      [3, [-0.57735, 0.57735, -0.57735], [5, 1, 2]],
      [4, [-0.57735, 0.57735, 0.57735], [2, 1, 4]],
      [5, [0.57735, -0.57735, -0.57735], [5, 0, 3]],
      [6, [0.57735, -0.57735, 0.57735], [3, 0, 4]],
      [7, [0.57735, 0.57735, -0.57735], [2, 0, 5]],
      [8, [0.57735, 0.57735, 0.57735], [4, 0, 2]],
    ],
  },
  10: {
    vertices: [
      [0, 0.947214, 0],
      [1, 0.1, 0],
      [0.309017, 0.1, 0.951057],
      [-0.809017, 0.1, 0.587785],
      [-0.809017, 0.1, -0.587785],
      [0.309017, 0.1, -0.951057],
      [0.809017, -0.1, 0.587785],
      [-0.309017, -0.1, 0.951057],
      [-1, -0.1, 0],
      [-0.309017, -0.1, -0.951057],
      [0.809017, -0.1, -0.587785],
      [0, -0.947214, 0],
    ],
    faces: [
      [1, [0.585099, 0.690616, 0.425099], [0, 1, 6, 2]],
      [2, [-0.223488, 0.690616, 0.687825], [0, 2, 7, 3]],
      [3, [-0.723222, 0.690616, 0], [0, 3, 8, 4]],
      [4, [-0.223488, 0.690616, -0.687825], [0, 4, 9, 5]],
      [5, [0.585099, 0.690616, -0.425099], [0, 5, 10, 1]],
      [7, [0.223488, -0.690616, 0.687825], [11, 6, 2, 7]],
      [6, [-0.585099, -0.690616, 0.425099], [11, 7, 3, 8]],
      [10, [-0.585099, -0.690616, -0.425099], [11, 8, 4, 9]],
      [9, [0.223488, -0.690616, -0.687825], [11, 9, 5, 10]],
      [8, [0.723222, -0.690616, 0], [11, 10, 1, 6]],
    ],
  },
  12: {
    vertices: [
      [-1, -1, -1],
      [-1, -1, 1],
      [-1, 1, -1],
      [-1, 1, 1],
      [1, -1, -1],
      [1, -1, 1],
      [1, 1, -1],
      [1, 1, 1],
      [0, -0.618034, -1.618034],
      [0, -0.618034, 1.618034],
      [0, 0.618034, -1.618034],
      [0, 0.618034, 1.618034],
      [-0.618034, -1.618034, 0],
      [-0.618034, 1.618034, 0],
      [0.618034, -1.618034, 0],
      [0.618034, 1.618034, 0],
      [-1.618034, 0, -0.618034],
      [-1.618034, 0, 0.618034],
      [1.618034, 0, -0.618034],
      [1.618034, 0, 0.618034],
    ],
    faces: [
      [1, [0, -0.850651, -0.525731], [14, 12, 0, 8, 4]],
      [2, [-0.525731, 0, -0.850651], [10, 8, 0, 16, 2]],
      [3, [-0.850651, -0.525731, 0], [17, 16, 0, 12, 1]],
      [4, [0, -0.850651, 0.525731], [5, 9, 1, 12, 14]],
      [5, [-0.525731, 0, 0.850651], [3, 17, 1, 9, 11]],
      [6, [-0.850651, 0.525731, 0], [3, 13, 2, 16, 17]],
      [9, [0, 0.850651, -0.525731], [6, 10, 2, 13, 15]],
      [8, [0.525731, 0, -0.850651], [6, 18, 4, 8, 10]],
      [7, [0.850651, -0.525731, 0], [5, 14, 4, 18, 19]],
      [12, [0, 0.850651, 0.525731], [15, 13, 3, 11, 7]],
      [11, [0.525731, 0, 0.850651], [11, 9, 5, 19, 7]],
      [10, [0.850651, 0.525731, 0], [19, 18, 6, 15, 7]],
    ],
  },
  20: {
    vertices: [
      [0, -1.618034, -1],
      [-1, 0, -1.618034],
      [-1.618034, -1, 0],
      [0, -1.618034, 1],
      [-1, 0, 1.618034],
      [-1.618034, 1, 0],
      [0, 1.618034, -1],
      [1, 0, -1.618034],
      [1.618034, -1, 0],
      [0, 1.618034, 1],
      [1, 0, 1.618034],
      [1.618034, 1, 0],
    ],
    faces: [
      [1, [-0.57735, -0.57735, -0.57735], [1, 0, 2]],
      [2, [-0.57735, -0.57735, 0.57735], [4, 2, 3]],
      [3, [-0.57735, 0.57735, -0.57735], [6, 1, 5]],
      [4, [-0.57735, 0.57735, 0.57735], [5, 4, 9]],
      [17, [0.57735, -0.57735, -0.57735], [8, 0, 7]],
      [18, [0.57735, -0.57735, 0.57735], [10, 3, 8]],
      [19, [0.57735, 0.57735, -0.57735], [7, 6, 11]],
      [20, [0.57735, 0.57735, 0.57735], [11, 9, 10]],
      [5, [0, -0.356822, -0.934172], [7, 0, 1]],
      [6, [0, -0.356822, 0.934172], [4, 3, 10]],
      [15, [0, 0.356822, -0.934172], [7, 1, 6]],
      [16, [0, 0.356822, 0.934172], [9, 4, 10]],
      [7, [-0.356822, -0.934172, 0], [2, 0, 3]],
      [8, [-0.356822, 0.934172, 0], [6, 5, 9]],
      [13, [0.356822, -0.934172, 0], [3, 0, 8]],
      [14, [0.356822, 0.934172, 0], [11, 6, 9]],
      [9, [-0.934172, 0, -0.356822], [5, 1, 2]],
      [10, [-0.934172, 0, 0.356822], [5, 2, 4]],
      [11, [0.934172, 0, -0.356822], [8, 7, 11]],
      [12, [0.934172, 0, 0.356822], [10, 8, 11]],
    ],
  },
};

const closeToVector = (actual: readonly number[] | undefined, expected: readonly number[]) => {
  expect(actual).toHaveLength(expected.length);
  for (const [i, value] of expected.entries()) expect(actual?.[i]).toBeCloseTo(value, 5);
};

describe.each(DIE_SIDES)('d%i', (sides) => {
  test('has one face per value, numbered 1 to the number of sides', () => {
    const shape = dieShape(sides);
    expect(shape.sides).toBe(sides);
    expect(shape.faces.map((face) => face.value).sort((a, b) => a - b)).toEqual(
      Array.from({ length: sides }, (_, i) => i + 1),
    );
  });

  test('has unit normals that are all different', () => {
    const shape = dieShape(sides);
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
    const shape = dieShape(sides);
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
    const shape = dieShape(sides);
    const corners = { 4: 3, 6: 4, 8: 3, 10: 4, 12: 5, 20: 3 }[sides];
    for (const face of shape.faces) expect(face.corners).toHaveLength(corners as number);
  });

  test('has the vertices and faces of the real solid, in a fixed order', () => {
    const shape = dieShape(sides);
    const { vertices, faces } = GEOMETRY[sides];
    expect(shape.vertices).toHaveLength(vertices.length);
    for (const [i, vertex] of vertices.entries()) closeToVector(shape.vertices[i], vertex);
    expect(shape.faces).toHaveLength(faces.length);
    for (const [i, [value, normal, corners]] of faces.entries()) {
      expect(shape.faces[i]?.value).toBe(value);
      closeToVector(shape.faces[i]?.normal, normal);
      expect(shape.faces[i]?.corners).toEqual(corners);
    }
  });

  test('lists the corners of each face in order around it, always turning the same way', () => {
    const shape = dieShape(sides);
    for (const face of shape.faces) {
      const points = face.corners.map((i) => shape.vertices[i] as Vec3);
      const turns = points.map((a, i) => {
        const b = points[(i + 1) % points.length] as Vec3;
        const c = points[(i + 2) % points.length] as Vec3;
        return dot(cross(sub(b, a), sub(c, b)), face.normal);
      });
      for (const turn of turns) expect(Math.sign(turn)).toBe(Math.sign(turns[0] as number));
      expect(Math.abs(turns[0] as number)).toBeGreaterThan(1e-6);
    }
  });

  test('lists the corners of a d4, d6, d8, d12 and d20 face counter-clockwise from outside', () => {
    if (sides === 10) return;
    const shape = dieShape(sides);
    for (const face of shape.faces) {
      const [a, b, c] = face.corners.map((i) => shape.vertices[i] as Vec3) as [Vec3, Vec3, Vec3];
      expect(dot(cross(sub(b, a), sub(c, b)), face.normal)).toBeGreaterThan(1e-6);
    }
  });

  test('is the same each time it is built', () => {
    expect(dieShape(sides)).toStrictEqual(dieShape(sides));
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
  test('is read at the top vertex: the value of a face is the vertex opposite it', () => {
    const { faces, vertices } = dieShape(4);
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
