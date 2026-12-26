import { dieColorOf } from './dieColor';
import { type DieSides, isDieSides } from './dieFaces';
import type { LabelVariant } from './dieLabels';
import { orientDie, posePath, ROLL_DURATION_MS } from './posePath';
import type { RolledDieMessage } from './RollMessage';
import { dot, fromAxisAngle, multiply, type Quat, sub, type Vec3 } from './vector';

/** `seed` drives its path; the server gave the face. */
export type StageDie = {
  sides: DieSides;
  value: number;
  seed: number;
  labels: LabelVariant;
  color: string;
};

export type DieFrame = {
  sides: DieSides;
  labels: LabelVariant;
  color: string;
  /** x and y 0 to 1 over the play zone; z is height. */
  position: Vec3;
  orientation: Quat;
};

export type DieRenderer = {
  draw(frames: readonly DieFrame[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

export type FrameLoop = {
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
};

export type FrameListener = (frames: readonly DieFrame[]) => void;

const SPACING = 0.16;

export const ZONE_WIDTH = 6;
export const ZONE_DEPTH = 4;
/** Lift at `position[2] = 1`. */
export const LIFT = 2.5;
const REST_HEIGHT = 0.6;
const CAMERA_HEIGHT = 9;
const CAMERA_BACK = 4;
const BASE_FOV_DEGREES = 30;
const ZONE_ASPECT = ZONE_WIDTH / ZONE_DEPTH;

/** So a board sized stage costs no more than a small block. */
const MAX_DRAWN_PIXELS = 450_000;
const MIN_PIXEL_RATIO = 0.5;
const MAX_PIXEL_RATIO = 2;

/** The device ratio, kept within the pixel budget. */
export function pixelRatioFor(width: number, height: number, deviceRatio: number): number {
  const wanted = Math.min(deviceRatio || 1, MAX_PIXEL_RATIO);
  const budget = Math.sqrt(MAX_DRAWN_PIXELS / (width * height));
  return Math.max(MIN_PIXEL_RATIO, Math.min(wanted, budget));
}

/** Vertical; widened on a stage narrower than the zone so it all fits. */
export function cameraFov(aspect: number): number {
  const half = Math.tan((BASE_FOV_DEGREES / 2) * (Math.PI / 180));
  return 2 * Math.atan(half * Math.max(1, ZONE_ASPECT / aspect)) * (180 / Math.PI);
}

/** 0 to 1 across and down, with the camera's projection. */
export function projectDie(position: Vec3, aspect: number): { x: number; y: number } {
  const [x, y, lift] = position;
  const camera: Vec3 = [0, CAMERA_HEIGHT, CAMERA_BACK];
  const toDie = sub(
    [(x - 0.5) * ZONE_WIDTH, REST_HEIGHT + lift * LIFT, (y - 0.5) * ZONE_DEPTH],
    camera,
  );
  const reach = Math.hypot(CAMERA_HEIGHT, CAMERA_BACK);
  const forward: Vec3 = [0, -CAMERA_HEIGHT / reach, -CAMERA_BACK / reach];
  const up: Vec3 = [0, CAMERA_BACK / reach, -CAMERA_HEIGHT / reach];
  const depth = dot(toDie, forward);
  const half = Math.tan((cameraFov(aspect) / 2) * (Math.PI / 180));
  const across = toDie[0] / depth / (half * aspect);
  const down = dot(toDie, up) / depth / half;
  return { x: (across + 1) / 2, y: (1 - down) / 2 };
}

/**
 * The first that counts, two d10 for a d100 (00 + 0 is 100). Empty without a 3D model: the flat die
 * takes over.
 */
export function mainDie(dice: readonly RolledDieMessage[]): RolledDieMessage | undefined {
  return dice.find((die) => !die.discarded) ?? dice[0];
}

export function stageDiceFor(
  dice: readonly RolledDieMessage[],
  seed: number,
  colorId: string | null = null,
): StageDie[] {
  const main = mainDie(dice);
  if (!main) return [];
  const color = dieColorOf(colorId).id;
  if (main.sides === 100) {
    const digits = main.value % 100;
    const face = (digit: number) => digit || 10;
    return [
      { sides: 10, value: face(Math.floor(digits / 10)), seed: seed >>> 0, labels: 'tens', color },
      { sides: 10, value: face(digits % 10), seed: (seed + 1) >>> 0, labels: 'units', color },
    ];
  }
  return isDieSides(main.sides)
    ? [{ sides: main.sides, value: main.value, seed: seed >>> 0, labels: 'number', color }]
    : [];
}

export function rollFrames(dice: readonly StageDie[], elapsedMs: number): DieFrame[] {
  const t = elapsedMs / ROLL_DURATION_MS;
  return dice.map((die, index) => {
    const pose = posePath(die.seed, t);
    const shift = (index - (dice.length - 1) / 2) * SPACING;
    return {
      sides: die.sides,
      labels: die.labels,
      color: die.color,
      position: [pose.x + shift, pose.y, pose.z],
      orientation: orientDie(die.sides, die.value, pose),
    };
  });
}

export function shakeFrames(
  sides: DieSides,
  elapsedMs: number,
  colorId: string | null = null,
): DieFrame[] {
  const tilt = multiply(
    fromAxisAngle([0, 1, 0], 0.7 * Math.sin(elapsedMs / 55)),
    fromAxisAngle([1, 0, 0], 0.6 * Math.sin(elapsedMs / 41)),
  );
  return [
    {
      sides,
      labels: 'number',
      color: dieColorOf(colorId).id,
      position: [
        0.5 + 0.04 * Math.sin(elapsedMs / 37),
        0.5 + 0.03 * Math.sin(elapsedMs / 53),
        0.35 + 0.1 * Math.abs(Math.sin(elapsedMs / 70)),
      ],
      orientation: tilt,
    },
  ];
}

export function playRoll(
  renderer: DieRenderer,
  dice: readonly StageDie[],
  loop: FrameLoop,
  onDone: () => void,
  onFrame?: FrameListener,
): () => void {
  let start: number | null = null;
  let frame = 0;
  const step = (now: number) => {
    start ??= now;
    const elapsed = Math.min(now - start, ROLL_DURATION_MS);
    const frames = rollFrames(dice, elapsed);
    renderer.draw(frames);
    onFrame?.(frames);
    if (elapsed >= ROLL_DURATION_MS) onDone();
    else frame = loop.request(step);
  };
  frame = loop.request(step);
  return () => loop.cancel(frame);
}

export function playShake(
  renderer: DieRenderer,
  sides: DieSides,
  loop: FrameLoop,
  colorId: string | null = null,
  onFrame?: FrameListener,
): () => void {
  let start: number | null = null;
  let frame = 0;
  const step = (now: number) => {
    start ??= now;
    const frames = shakeFrames(sides, now - start, colorId);
    renderer.draw(frames);
    onFrame?.(frames);
    frame = loop.request(step);
  };
  frame = loop.request(step);
  return () => loop.cancel(frame);
}
