import { cross, dot, normalize, scale, sub, type Vec3 } from './vector';

export type DieFace = {
  value: number;
  /** Outward unit normal of the face. */
  normal: Vec3;
  /**
   * The direction that must point up for this value to be the result. It is the normal of the
   * face, except on a d4, which is read at its top vertex: there it is the direction of the
   * vertex, the one opposite the face lying on the table.
   */
  top: Vec3;
  /** Indices into `vertices`, in order around the face. */
  corners: readonly number[];
};

export type DieShape = {
  sides: number;
  vertices: readonly Vec3[];
  faces: readonly DieFace[];
};

export const DIE_SIDES = [4, 6, 8, 10, 12, 20] as const;
export type DieSides = (typeof DIE_SIDES)[number];

const PHI = (1 + Math.sqrt(5)) / 2;

const centroid = (points: readonly Vec3[]): Vec3 =>
  scale(
    points.reduce<Vec3>((sum, p) => [sum[0] + p[0], sum[1] + p[1], sum[2] + p[2]], [0, 0, 0]),
    1 / points.length,
  );

const faceNormal = (points: readonly Vec3[]): Vec3 => {
  const [a, b, c] = points as [Vec3, Vec3, Vec3];
  const normal = normalize(cross(sub(b, a), sub(c, a)));
  return scale(normal, Math.sign(dot(normal, centroid(points))));
};

/** Orders the corners of a convex face counter-clockwise seen from outside. */
function orderAround(normal: Vec3, corners: readonly number[], vertices: readonly Vec3[]) {
  const center = centroid(corners.map((i) => vertices[i] as Vec3));
  const reference = normalize(sub(vertices[corners[0] as number] as Vec3, center));
  const side = cross(normal, reference);
  const angleOf = (index: number) => {
    const offset = sub(vertices[index] as Vec3, center);
    return Math.atan2(dot(offset, side), dot(offset, reference));
  };
  return [...corners].sort((a, b) => angleOf(a) - angleOf(b));
}

/** The corners of the face with this normal: every vertex that is as far along it as the best one. */
function cornersFor(normal: Vec3, vertices: readonly Vec3[]): number[] {
  const best = Math.max(...vertices.map((v) => dot(v, normal)));
  // Stryker disable next-line EqualityOperator: equivalent, no vertex lies exactly on the tolerance
  return vertices.flatMap((v, i) => (dot(v, normal) > best - 1e-6 ? [i] : []));
}

/**
 * Numbers a set of faces so that opposite faces add up to `sides + 1`, the way real dice are made.
 * The first of each pair gets the next number up.
 */
function numbered(normals: readonly Vec3[]): number[] {
  const values = normals.map(() => 0);
  const sides = normals.length;
  let next = 1;
  normals.forEach((normal, index) => {
    if (values[index] !== 0) return;
    // Stryker disable next-line EqualityOperator: equivalent, no pair of normals is exactly on the tolerance
    const opposite = normals.findIndex((other) => dot(other, normal) < -1 + 1e-6);
    values[index] = next;
    values[opposite] = sides + 1 - next;
    next += 1;
  });
  return values;
}

function fromNormals(sides: number, vertices: Vec3[], normals: Vec3[]): DieShape {
  const unit = normals.map(normalize);
  const values = numbered(unit);
  const faces = unit.map((normal, i) => ({
    value: values[i] as number,
    normal,
    top: normal,
    corners: orderAround(normal, cornersFor(normal, vertices), vertices),
  }));
  return { sides, vertices, faces };
}

const signs = [-1, 1] as const;

function d4(): DieShape {
  const vertices: Vec3[] = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ];
  const faces = vertices.map((vertex, index) => {
    const corners = [0, 1, 2, 3].filter((i) => i !== index);
    const normal = faceNormal(corners.map((i) => vertices[i] as Vec3));
    return {
      value: index + 1,
      normal,
      top: normalize(vertex),
      corners: orderAround(normal, corners, vertices),
    };
  });
  return { sides: 4, vertices, faces };
}

function d6(): DieShape {
  const vertices = signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec3 => [x, y, z])));
  return fromNormals(6, vertices, [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]);
}

function d8(): DieShape {
  const vertices: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const normals = signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec3 => [x, y, z])));
  return fromNormals(8, vertices, normals);
}

/** The pentagonal trapezohedron: ten kites, five up and five down, planar by construction. */
function d10(): DieShape {
  const ring = 1;
  const lift = 0.1;
  const c36 = Math.cos(Math.PI / 5);
  const apex = (lift * (1 + c36)) / (1 - c36);
  const upper = (k: number): Vec3 => {
    const angle = (2 * Math.PI * k) / 5;
    return [ring * Math.cos(angle), lift, ring * Math.sin(angle)];
  };
  const lower = (k: number): Vec3 => {
    const angle = (2 * Math.PI * k) / 5 + Math.PI / 5;
    return [ring * Math.cos(angle), -lift, ring * Math.sin(angle)];
  };
  const range = [0, 1, 2, 3, 4];
  // 0 top apex, 1..5 upper ring, 6..10 lower ring, 11 bottom apex.
  const vertices: Vec3[] = [[0, apex, 0], ...range.map(upper), ...range.map(lower), [0, -apex, 0]];
  const mod = (k: number) => ((k % 5) + 5) % 5;
  const u = (k: number) => 1 + mod(k);
  const l = (k: number) => 6 + mod(k);
  const kites = [
    ...range.map((k) => ({ value: k + 1, corners: [0, u(k), l(k), u(k + 1)] })),
    ...range.map((j) => ({ value: 10 - mod(j - 2), corners: [11, l(j), u(j + 1), l(j + 1)] })),
  ];
  const faces = kites.map(({ value, corners }) => {
    const normal = faceNormal(corners.map((i) => vertices[i] as Vec3));
    return { value, normal, top: normal, corners };
  });
  return { sides: 10, vertices, faces };
}

function d12(): DieShape {
  const inverse = 1 / PHI;
  const vertices: Vec3[] = [
    ...signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec3 => [x, y, z]))),
    ...signs.flatMap((a) => signs.map((b): Vec3 => [0, a * inverse, b * PHI])),
    ...signs.flatMap((a) => signs.map((b): Vec3 => [a * inverse, b * PHI, 0])),
    ...signs.flatMap((a) => signs.map((b): Vec3 => [a * PHI, 0, b * inverse])),
  ];
  const normals = icosahedronVertices();
  return fromNormals(12, vertices, normals);
}

function icosahedronVertices(): Vec3[] {
  return signs.flatMap((a) =>
    signs.flatMap((b): Vec3[] => [
      [0, a * PHI, b],
      [a, 0, b * PHI],
      [a * PHI, b, 0],
    ]),
  );
}

function d20(): DieShape {
  const dodecahedron = d12().vertices;
  return fromNormals(20, icosahedronVertices(), [...dodecahedron]);
}

const BUILDERS: Record<DieSides, () => DieShape> = {
  4: d4,
  6: d6,
  8: d8,
  10: d10,
  12: d12,
  20: d20,
};

const cache = new Map<number, DieShape>();

export function isDieSides(sides: number): sides is DieSides {
  return (DIE_SIDES as readonly number[]).includes(sides);
}

/** The geometry of a polyhedral die; the shapes are built once. */
export function dieShape(sides: DieSides): DieShape {
  const known = cache.get(sides);
  if (known) return known;
  const built = BUILDERS[sides]();
  cache.set(sides, built);
  return built;
}

export function faceOf(shape: DieShape, value: number): DieFace | undefined {
  return shape.faces.find((face) => face.value === value);
}
