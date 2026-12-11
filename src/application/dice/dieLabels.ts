import { type DieSides, dieShape } from './dieFaces';
import { cross, dot, normalize, sub, type Vec3 } from './vector';

/**
 * What a face shows: its value, or the digits of a percentile pair. On the tens die the faces read
 * 00, 10, ... 90 and on the units die 0 to 9; face 10 is the zero on both, so 00 + 0 is 100.
 */
export type LabelVariant = 'number' | 'tens' | 'units';

export type FaceLabel = {
  text: string;
  /** Position in the cell of the face, from -1 to 1, y up. */
  x: number;
  y: number;
  /** Clockwise turn of the text, in radians. */
  angle: number;
};

export type FaceLayout = {
  value: number;
  /** The corners of the face in the cell of the face, from -1 to 1, y up, in the order of `corners`. */
  corners: readonly (readonly [number, number])[];
  labels: readonly FaceLabel[];
};

const FILL = 0.95;
const D4_INSET = 0.62;

export function labelText(value: number, variant: LabelVariant): string {
  if (variant === 'number') return String(value);
  const digit = value % 10;
  return variant === 'units' ? String(digit) : `${digit}0`;
}

/** Where each face of the die is drawn in its cell, and what is written on it. */
export function faceLayouts(sides: DieSides, variant: LabelVariant): FaceLayout[] {
  const shape = dieShape(sides);
  return shape.faces.map((face) => {
    const points = face.corners.map((i) => shape.vertices[i] as Vec3);
    const center = points
      .reduce<Vec3>((sum, p) => [sum[0] + p[0], sum[1] + p[1], sum[2] + p[2]], [0, 0, 0])
      .map((n) => n / points.length) as unknown as Vec3;
    const up = normalize(sub(points[0] as Vec3, center));
    const right = cross(up, face.normal);
    const flat = points.map((p) => {
      const offset = sub(p, center);
      return [dot(offset, right), dot(offset, up)] as const;
    });
    const reach = Math.max(...flat.map(([x, y]) => Math.hypot(x, y)));
    const fit = FILL / reach;
    const corners = flat.map(([x, y]) => [x * fit, y * fit] as const);
    if (sides !== 4) {
      return {
        value: face.value,
        corners,
        labels: [{ text: labelText(face.value, variant), x: 0, y: 0, angle: 0 }],
      };
    }
    const labels = face.corners.map((vertex, index) => {
      const [x, y] = corners[index] as readonly [number, number];
      return {
        text: String(vertex + 1),
        x: x * D4_INSET,
        y: y * D4_INSET,
        angle: Math.atan2(x, y),
      };
    });
    return { value: face.value, corners, labels };
  });
}
