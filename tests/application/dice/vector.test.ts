import { describe, expect, test } from 'vitest';
import {
  cross,
  dot,
  fromAxisAngle,
  fromUnitVectors,
  multiply,
  normalize,
  rotate,
  scale,
  sub,
} from '../../../src/application/dice/vector';

const close = (a: readonly number[], b: readonly number[]) => {
  for (const [i, value] of a.entries()) expect(value).toBeCloseTo(b[i] as number, 9);
};

describe('vectors', () => {
  test('dot, cross, sub, scale and normalize', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(cross([1, 2, 3], [4, 5, 6])).toEqual([-3, 6, -3]);
    expect(sub([5, 7, 9], [1, 2, 3])).toEqual([4, 5, 6]);
    expect(scale([1, 2, 3], 2)).toEqual([2, 4, 6]);
    close(normalize([3, 0, 4]), [0.6, 0, 0.8]);
  });
});

describe('quaternions', () => {
  test('a quarter turn about y takes x to minus z', () => {
    close(rotate(fromAxisAngle([0, 1, 0], Math.PI / 2), [1, 0, 0]), [0, 0, -1]);
  });

  test('multiplying composes the right one first', () => {
    const turnY = fromAxisAngle([0, 1, 0], Math.PI / 2);
    const turnX = fromAxisAngle([1, 0, 0], Math.PI / 2);
    const both = multiply(turnX, turnY);
    close(rotate(both, [1, 0, 0]), rotate(turnX, rotate(turnY, [1, 0, 0])));
    close(rotate(both, [0, 0, 1]), rotate(turnX, rotate(turnY, [0, 0, 1])));
    close(multiply([1, 0, 0, 0], [0, 1, 0, 0]), [0, 0, 1, 0]);
    close(multiply([0, 0, 0, 2], [0, 0, 0, 3]), [0, 0, 0, 6]);
    close(multiply([1, 2, 3, 4], [5, 6, 7, 8]), [24, 48, 48, -6]);
  });
});

describe('fromUnitVectors, exactly', () => {
  test('turns x onto z about the minus y axis, keeping every component', () => {
    close(fromUnitVectors([1, 0, 0], [0, 0, 1]), [0, -Math.SQRT1_2, 0, Math.SQRT1_2]);
    close(fromUnitVectors([0, 0, 1], [0, 1, 0]), [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    close(fromUnitVectors([0, 1, 0], [1, 0, 0]), [0, 0, -Math.SQRT1_2, Math.SQRT1_2]);
  });

  test('picks the axis to turn about by how far along x the vector points', () => {
    const y = Math.sqrt(0.19);
    close(fromUnitVectors([0.9, y, 0], [-0.9, -y, 0]), [0, 0, 1, 0]);
    const z = Math.sqrt(1 - 0.89 ** 2);
    close(fromUnitVectors([0.89, z, 0], [-0.89, -z, 0]), [0, 0, -1, 0]);
  });

  test('does not treat a dot product right at the limit as opposite', () => {
    const limit = -1 + 1e-12;
    close(rotate(fromUnitVectors([1, 0, 0], [limit, 0, 0]), [1, 0, 0]), [1, 0, 0]);
  });
});
