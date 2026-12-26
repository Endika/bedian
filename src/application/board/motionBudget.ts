/** Below this, measured over `MEASURE_MS`, the board stays still. */
export const MIN_FPS = 24;
export const MEASURE_MS = 2000;
/** 0 to 1; on battery, strictly below it the board stays still. */
export const LOW_BATTERY_LEVEL = 0.2;

export type BatteryState = { level: number; charging: boolean };

/** Null or false when the browser cannot tell. */
export type MotionInputs = {
  /** The app has no setting of its own for it. */
  prefersReducedMotion: boolean;
  saveData: boolean;
  battery: BatteryState | null;
  fps: number | null;
};

export type MotionDecision = 'animated' | 'still';

const isLowBattery = (battery: BatteryState | null): boolean =>
  battery !== null &&
  !battery.charging &&
  Number.isFinite(battery.level) &&
  battery.level < LOW_BATTERY_LEVEL;

const isSlow = (fps: number | null): boolean => Number.isFinite(fps) && (fps as number) < MIN_FPS;

/**
 * The still map is the same picture for everyone. A charging device is never held back for its
 * battery, and unknowns count as no reason.
 */
export function decideMotion(inputs: MotionInputs): MotionDecision {
  if (inputs.prefersReducedMotion || inputs.saveData) return 'still';
  if (isLowBattery(inputs.battery) || isSlow(inputs.fps)) return 'still';
  return 'animated';
}

export const framesPerSecond = (frames: number, elapsedMs: number): number | null =>
  elapsedMs > 0 ? (frames * 1000) / elapsedMs : null;

export type FpsProbe = {
  /** Null until `MEASURE_MS` have passed, then the measure for good. */
  tick(now: number): number | null;
  /** For frame gaps that say nothing of the device (a hidden tab). */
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
      start = null;
      frames = 0;
    },
  };
}
