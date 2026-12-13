import { describe, expect, test } from 'vitest';
import {
  createFpsProbe,
  decideMotion,
  framesPerSecond,
  LOW_BATTERY_LEVEL,
  MEASURE_MS,
  MIN_FPS,
  type MotionInputs,
} from '../../../src/application/board/motionBudget';

const calm: MotionInputs = {
  prefersReducedMotion: false,
  saveData: false,
  battery: null,
  fps: null,
};

test('the thresholds are 24 fps over 2 seconds and a fifth of the battery', () => {
  expect(MIN_FPS).toBe(24);
  expect(MEASURE_MS).toBe(2000);
  expect(LOW_BATTERY_LEVEL).toBe(0.2);
});

describe('decideMotion', () => {
  const cases: [string, Partial<MotionInputs>, 'animated' | 'still'][] = [
    ['nothing known', {}, 'animated'],
    ['reduced motion asked', { prefersReducedMotion: true }, 'still'],
    ['data saver on', { saveData: true }, 'still'],
    ['both asked for', { prefersReducedMotion: true, saveData: true }, 'still'],
    [
      'reduced motion even when charging and fast',
      { prefersReducedMotion: true, battery: { level: 1, charging: true }, fps: 60 },
      'still',
    ],
    [
      'data saver even when charging and fast',
      { saveData: true, battery: { level: 1, charging: true }, fps: 60 },
      'still',
    ],
    ['fps 60', { fps: 60 }, 'animated'],
    ['fps 24 exactly', { fps: 24 }, 'animated'],
    ['fps just under 24', { fps: 23.99 }, 'still'],
    ['fps 0', { fps: 0 }, 'still'],
    ['fps not a number', { fps: Number.NaN }, 'animated'],
    ['battery full on battery', { battery: { level: 1, charging: false } }, 'animated'],
    ['battery 0.21 on battery', { battery: { level: 0.21, charging: false } }, 'animated'],
    ['battery 0.2 exactly on battery', { battery: { level: 0.2, charging: false } }, 'animated'],
    ['battery 0.19 on battery', { battery: { level: 0.19, charging: false } }, 'still'],
    ['battery 0 on battery', { battery: { level: 0, charging: false } }, 'still'],
    ['battery 0.05 charging', { battery: { level: 0.05, charging: true } }, 'animated'],
    ['battery 0 charging', { battery: { level: 0, charging: true } }, 'animated'],
    ['battery level not a number', { battery: { level: Number.NaN, charging: false } }, 'animated'],
    ['low battery and fast', { battery: { level: 0.1, charging: false }, fps: 60 }, 'still'],
    ['full battery and slow', { battery: { level: 0.9, charging: false }, fps: 10 }, 'still'],
    ['charging and slow', { battery: { level: 0.9, charging: true }, fps: 10 }, 'still'],
    [
      'charging, fast, nothing else',
      { battery: { level: 0.1, charging: true }, fps: 30 },
      'animated',
    ],
  ];
  test.each(cases)('%s', (_name, changes, expected) => {
    expect(decideMotion({ ...calm, ...changes })).toBe(expected);
  });
});

describe('framesPerSecond', () => {
  test('is frames over seconds', () => {
    expect(framesPerSecond(48, 2000)).toBe(24);
    expect(framesPerSecond(30, 500)).toBe(60);
    expect(framesPerSecond(1, 4000)).toBe(0.25);
  });
  test('is unknown when no time has passed', () => {
    expect(framesPerSecond(5, 0)).toBeNull();
    expect(framesPerSecond(5, -1)).toBeNull();
  });
});

describe('createFpsProbe', () => {
  /** Frames every `step` ms from `from`, `count` of them. */
  const feed = (
    probe: ReturnType<typeof createFpsProbe>,
    from: number,
    step: number,
    count: number,
  ) => {
    let last: number | null = null;
    for (let i = 0; i < count; i++) last = probe.tick(from + i * step);
    return last;
  };

  test('knows nothing until 2 seconds have passed since the first frame', () => {
    const probe = createFpsProbe();
    expect(probe.tick(1000)).toBeNull();
    expect(probe.tick(1500)).toBeNull();
    expect(probe.tick(2999)).toBeNull();
  });

  test('measures at the first frame 2 seconds after the first, counting the frames since it', () => {
    const probe = createFpsProbe();
    expect(feed(probe, 1000, 50, 41)).toBe(20);
  });

  test('measures a fast device', () => {
    expect(feed(createFpsProbe(), 0, 1000 / 60, 121)).toBeCloseTo(60, 5);
  });

  test('measures exactly 24 for 48 frames in 2 seconds', () => {
    const probe = createFpsProbe();
    probe.tick(0);
    for (let i = 1; i < 48; i++) expect(probe.tick((i * 2000) / 48)).toBeNull();
    expect(probe.tick(2000)).toBe(24);
  });

  test('keeps the measure once taken', () => {
    const probe = createFpsProbe();
    expect(feed(probe, 0, 50, 41)).toBe(20);
    expect(probe.tick(5000)).toBe(20);
    probe.reset();
    expect(probe.tick(9000)).toBe(20);
  });

  test('starts again after a reset, forgetting the frames before it', () => {
    const probe = createFpsProbe();
    feed(probe, 0, 50, 20);
    probe.reset();
    expect(probe.tick(60_000)).toBeNull();
    expect(probe.tick(61_000)).toBeNull();
    expect(probe.tick(62_000)).toBe(1);
  });
});
