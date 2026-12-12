import { seededRng } from '../../domain/shared/seededRng';
import { type DieSides, dieShape, faceOf } from './dieFaces';
import {
  fromAxisAngle,
  fromUnitVectors,
  multiply,
  normalize,
  type Quat,
  UP,
  type Vec3,
} from './vector';

/** The fixed length of every roll, whatever the screen. */
export const ROLL_DURATION_MS = 1600;

export type DiePose = {
  /** Position in the play zone: x and y run from 0 to 1 on any screen, z is the height above the table. */
  x: number;
  y: number;
  z: number;
  /** The tumble still to unwind: the identity at t = 1. */
  spin: Quat;
  /** A turn about the vertical, so that every roll ends facing a different way. */
  yaw: number;
};

const BOUNCES = 3;
const PEAK = 1.4;
const MIN_TURNS = 2.5;
const EXTRA_TURNS = 3;
const GRID = 1000;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** The same value for the same seed and index, with no state shared between calls. */
function draw(seed: number, index: number, low: number, high: number): number {
  const rng = seededRng((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0);
  return low + (rng.nextInt(0, GRID) / GRID) * (high - low);
}

/**
 * Where the die is at moment `t` (0 to 1) of a roll with this seed: it comes in from a side,
 * bounces three times with less height each time and settles near the middle. A pure function of
 * `(seed, t)`: nothing is carried from one frame to the next, so two screens always agree.
 */
export function posePath(seed: number, t: number): DiePose {
  const time = clamp01(t);
  const travel = easeOut(time);
  const side = draw(seed, 0, 0, 1) < 0.5 ? 0.08 : 0.92;
  const startY = draw(seed, 1, 0.2, 0.8);
  const endX = draw(seed, 2, 0.35, 0.65);
  const endY = draw(seed, 3, 0.35, 0.65);
  const peak = draw(seed, 4, 0.8, 1) * PEAK;
  const axis: Vec3 = normalize([
    draw(seed, 5, -1, 1),
    draw(seed, 6, -1, 1),
    draw(seed, 7, -1, 1) + 1.5,
  ]);
  const turns = MIN_TURNS + draw(seed, 8, 0, EXTRA_TURNS);
  const direction = draw(seed, 9, 0, 1) < 0.5 ? -1 : 1;
  return {
    x: side + (endX - side) * travel,
    y: startY + (endY - startY) * travel,
    z: peak * (1 - time) ** 2 * Math.abs(Math.sin(Math.PI * BOUNCES * time)),
    spin: fromAxisAngle(axis, direction * turns * 2 * Math.PI * (1 - travel)),
    yaw: draw(seed, 10, 0, 2 * Math.PI),
  };
}

/**
 * The orientation of a die of `sides` at this pose, so that the face with the value the server
 * gave ends up on top when the spin has run out.
 * A d4 is read at its top vertex: the value is the one whose vertex points up.
 */
export function orientDie(sides: DieSides, face: number, pose: DiePose): Quat {
  const found = faceOf(dieShape(sides), face);
  if (!found) throw new RangeError(`A d${sides} has no face ${face}`);
  const upright = multiply(fromAxisAngle(UP, pose.yaw), fromUnitVectors(found.top, UP));
  return multiply(pose.spin, upright);
}
