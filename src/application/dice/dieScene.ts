import { type DieSides, isDieSides } from './dieFaces';
import type { LabelVariant } from './dieLabels';
import { orientDie, posePath, ROLL_DURATION_MS } from './posePath';
import type { RolledDieMessage } from './RollMessage';
import { fromAxisAngle, multiply, type Quat, type Vec3 } from './vector';

/** A die that is drawn: its kind, the face the server gave and the seed of its path. */
export type StageDie = { sides: DieSides; value: number; seed: number; labels: LabelVariant };

export type DieFrame = {
  sides: DieSides;
  labels: LabelVariant;
  /** Position in the play zone (x and y from 0 to 1) and height above the table. */
  position: Vec3;
  orientation: Quat;
};

/** What the scene needs from a renderer; a fake one stands in for WebGL in tests. */
export type DieRenderer = {
  draw(frames: readonly DieFrame[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

export type FrameLoop = {
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
};

const SPACING = 0.16;

/**
 * The die that is animated for a roll: the first one that counts, and two d10 (tens and units,
 * 00 + 0 being 100) for a d100. A die with no 3D model gives an empty list, and the flat die takes over.
 */
export function stageDiceFor(dice: readonly RolledDieMessage[], seed: number): StageDie[] {
  const main = dice.find((die) => !die.discarded) ?? dice[0];
  if (!main) return [];
  if (main.sides === 100) {
    const digits = main.value % 100;
    const face = (digit: number) => digit || 10;
    return [
      { sides: 10, value: face(Math.floor(digits / 10)), seed: seed >>> 0, labels: 'tens' },
      { sides: 10, value: face(digits % 10), seed: (seed + 1) >>> 0, labels: 'units' },
    ];
  }
  return isDieSides(main.sides)
    ? [{ sides: main.sides, value: main.value, seed: seed >>> 0, labels: 'number' }]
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
      position: [pose.x + shift, pose.y, pose.z],
      orientation: orientDie(die.sides, die.value, pose),
    };
  });
}

/** The die rattling in the hand while the server answers: not part of the path. */
export function shakeFrames(sides: DieSides, elapsedMs: number): DieFrame[] {
  const tilt = multiply(
    fromAxisAngle([0, 1, 0], 0.7 * Math.sin(elapsedMs / 55)),
    fromAxisAngle([1, 0, 0], 0.6 * Math.sin(elapsedMs / 41)),
  );
  return [
    {
      sides,
      labels: 'number',
      position: [
        0.5 + 0.04 * Math.sin(elapsedMs / 37),
        0.5 + 0.03 * Math.sin(elapsedMs / 53),
        0.35 + 0.1 * Math.abs(Math.sin(elapsedMs / 70)),
      ],
      orientation: tilt,
    },
  ];
}

/** Plays a roll to its end, then calls `onDone`. Returns what stops it early. */
export function playRoll(
  renderer: DieRenderer,
  dice: readonly StageDie[],
  loop: FrameLoop,
  onDone: () => void,
): () => void {
  let start: number | null = null;
  let frame = 0;
  const step = (now: number) => {
    start ??= now;
    const elapsed = Math.min(now - start, ROLL_DURATION_MS);
    renderer.draw(rollFrames(dice, elapsed));
    if (elapsed >= ROLL_DURATION_MS) onDone();
    else frame = loop.request(step);
  };
  frame = loop.request(step);
  return () => loop.cancel(frame);
}

/** Shakes the die until stopped. */
export function playShake(renderer: DieRenderer, sides: DieSides, loop: FrameLoop): () => void {
  let start: number | null = null;
  let frame = 0;
  const step = (now: number) => {
    start ??= now;
    renderer.draw(shakeFrames(sides, now - start));
    frame = loop.request(step);
  };
  frame = loop.request(step);
  return () => loop.cancel(frame);
}
