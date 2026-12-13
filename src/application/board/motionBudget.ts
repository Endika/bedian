/** Below this many frames a second, measured over the first `MEASURE_MS`, the board stays still. */
export const MIN_FPS = 24;
/** How long the first frames are watched before judging the device. */
export const MEASURE_MS = 2000;
/** On battery, below this charge (0 to 1) the board stays still; at this charge exactly it still moves. */
export const LOW_BATTERY_LEVEL = 0.2;

export type BatteryState = { level: number; charging: boolean };

/** What is known about the device; every part may be unknown (`null`) or false when the browser cannot tell. */
export type MotionInputs = {
  /** The system asks for less motion. The app has no setting of its own for it. */
  prefersReducedMotion: boolean;
  /** `navigator.connection.saveData`. */
  saveData: boolean;
  battery: BatteryState | null;
  /** Frames a second over the first `MEASURE_MS`, or null while it has not been measured. */
  fps: number | null;
};

export type MotionDecision = 'animated' | 'still';

const isLowBattery = (battery: BatteryState | null): boolean =>
  battery !== null &&
  !battery.charging &&
  Number.isFinite(battery.level) &&
  battery.level < LOW_BATTERY_LEVEL;

const isSlow = (fps: number | null): boolean =>
  fps !== null && Number.isFinite(fps) && fps < MIN_FPS;

/**
 * Whether the map moves. Any reason to save is enough for it to stay still; the still map is always
 * the same picture, so nobody sees a different board for having a slower device. A charging device
 * is never held back for its battery, and what cannot be known counts as no reason.
 */
export function decideMotion(inputs: MotionInputs): MotionDecision {
  if (inputs.prefersReducedMotion || inputs.saveData) return 'still';
  if (isLowBattery(inputs.battery) || isSlow(inputs.fps)) return 'still';
  return 'animated';
}

/** Frames a second, or null when no time has passed. */
export const framesPerSecond = (frames: number, elapsedMs: number): number | null =>
  elapsedMs > 0 ? (frames * 1000) / elapsedMs : null;

export type FpsProbe = {
  /** Call with the timestamp of every frame; null until `MEASURE_MS` have passed since the first, then the measure for good. */
  tick(now: number): number | null;
  /** Starts the window again, for when frames stopped for a reason that says nothing of the device (a hidden tab). */
  reset(): void;
};

export function createFpsProbe(): FpsProbe {
  let start: number | null = null;
  let frames = 0;
  let result: number | null = null;
  return {
    tick(now) {
      if (result !== null) return result;
      if (start === null) {
        start = now;
        return null;
      }
      frames++;
      const elapsed = now - start;
      if (elapsed >= MEASURE_MS) result = framesPerSecond(frames, elapsed);
      return result;
    },
    reset() {
      if (result !== null) return;
      start = null;
      frames = 0;
    },
  };
}
