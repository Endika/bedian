export type Vec3 = readonly [number, number, number];

/** A unit quaternion as [x, y, z, w]. */
export type Quat = readonly [number, number, number, number];

export const UP: Vec3 = [0, 1, 0];
export const IDENTITY: Quat = [0, 0, 0, 1];

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const scale = (a: Vec3, factor: number): Vec3 => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];

export const normalize = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));

export function multiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function fromAxisAngle(axis: Vec3, angle: number): Quat {
  const half = angle / 2;
  const s = Math.sin(half);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)];
}

/** The shortest rotation taking the unit vector `from` onto the unit vector `to`. */
export function fromUnitVectors(from: Vec3, to: Vec3): Quat {
  const d = dot(from, to);
  if (d < -1 + 1e-12) {
    const axis = Math.abs(from[0]) < 0.9 ? cross(from, [1, 0, 0]) : cross(from, [0, 1, 0]);
    return fromAxisAngle(normalize(axis), Math.PI);
  }
  const [x, y, z] = cross(from, to);
  const length = Math.hypot(x, y, z, 1 + d);
  return [x / length, y / length, z / length, (1 + d) / length];
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q;
  const t = scale(cross([qx, qy, qz], v), 2);
  const c = cross([qx, qy, qz], t);
  return [v[0] + qw * t[0] + c[0], v[1] + qw * t[1] + c[1], v[2] + qw * t[2] + c[2]];
}
