import { describe, expect, test, vi } from 'vitest';
import {
  type DieFrame,
  type DieRenderer,
  type FrameLoop,
  playRoll,
  playShake,
  rollFrames,
  shakeFrames,
  stageDiceFor,
} from '../../../src/application/dice/dieScene';
import { orientDie, posePath, ROLL_DURATION_MS } from '../../../src/application/dice/posePath';

const die = (sides: number, value: number, discarded = false) => ({
  term: 0,
  sides,
  value,
  discarded,
});

function fakeRenderer() {
  const drawn: (readonly DieFrame[])[] = [];
  const renderer: DieRenderer = {
    draw: (frames) => void drawn.push(frames),
    resize: vi.fn(),
    dispose: vi.fn(),
  };
  return { renderer, drawn };
}

/** A manual clock: `tick(ms)` runs the callbacks asked for so far at that time. */
function fakeLoop() {
  let next = 1;
  const pending = new Map<number, (now: number) => void>();
  const loop: FrameLoop = {
    request(callback) {
      const id = next++;
      pending.set(id, callback);
      return id;
    },
    cancel: (id) => void pending.delete(id),
  };
  return {
    loop,
    pending,
    tick(now: number) {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(now);
    },
  };
}

describe('stageDiceFor', () => {
  test('animates the first die that counts, and leaves the rest to the card', () => {
    expect(stageDiceFor([die(20, 3, true), die(20, 17), die(20, 9)], 77)).toEqual([
      { sides: 20, value: 17, seed: 77, labels: 'number' },
    ]);
  });

  test('falls back to the first die when all are discarded', () => {
    expect(stageDiceFor([die(6, 2, true)], 5)).toEqual([
      { sides: 6, value: 2, seed: 5, labels: 'number' },
    ]);
  });

  test('animates nothing without dice', () => {
    expect(stageDiceFor([], 1)).toEqual([]);
  });

  test('has no model for a die that is not a polyhedral one', () => {
    expect(stageDiceFor([die(3, 2)], 1)).toEqual([]);
    expect(stageDiceFor([die(1000, 2)], 1)).toEqual([]);
    expect(stageDiceFor([die(2, 1)], 1)).toEqual([]);
  });

  test('plays every polyhedral die', () => {
    for (const sides of [4, 6, 8, 10, 12, 20]) {
      expect(stageDiceFor([die(sides, 1)], 1)).toEqual([
        { sides, value: 1, seed: 1, labels: 'number' },
      ]);
    }
  });

  test('makes a d100 two d10, tens and units, with their own seeds', () => {
    const pair = (value: number) => stageDiceFor([die(100, value)], 10);
    const read = (value: number) => pair(value).map((d) => [d.labels, d.value]);
    expect(pair(57)).toEqual([
      { sides: 10, value: 5, seed: 10, labels: 'tens' },
      { sides: 10, value: 7, seed: 11, labels: 'units' },
    ]);
    expect(read(1)).toEqual([
      ['tens', 10],
      ['units', 1],
    ]);
    expect(read(10)).toEqual([
      ['tens', 1],
      ['units', 10],
    ]);
    expect(read(11)).toEqual([
      ['tens', 1],
      ['units', 1],
    ]);
    expect(read(99)).toEqual([
      ['tens', 9],
      ['units', 9],
    ]);
    expect(read(100)).toEqual([
      ['tens', 10],
      ['units', 10],
    ]);
  });

  test('wraps the seed to 32 bits', () => {
    expect(stageDiceFor([die(100, 5)], 4294967295)[1]?.seed).toBe(0);
    expect(stageDiceFor([die(6, 5)], -1)[0]?.seed).toBe(4294967295);
  });
});

describe('rollFrames', () => {
  test('puts each die where its path says, with the face on top at the end', () => {
    const dice = [{ sides: 20 as const, value: 13, seed: 99, labels: 'number' as const }];
    const [frame] = rollFrames(dice, ROLL_DURATION_MS * 0.5);
    const pose = posePath(99, 0.5);
    expect(frame).toEqual({
      sides: 20,
      labels: 'number',
      position: [pose.x, pose.y, pose.z],
      orientation: orientDie(20, 13, pose),
    });
    expect(rollFrames(dice, ROLL_DURATION_MS)[0]?.orientation).toEqual(
      orientDie(20, 13, posePath(99, 1)),
    );
  });

  test('spreads two dice side by side', () => {
    const dice = [
      { sides: 10 as const, value: 1, seed: 4, labels: 'tens' as const },
      { sides: 10 as const, value: 2, seed: 4, labels: 'units' as const },
    ];
    const [left, right] = rollFrames(dice, 800);
    const pose = posePath(4, 0.5);
    expect(left?.position[0]).toBeCloseTo(pose.x - 0.08, 12);
    expect(right?.position[0]).toBeCloseTo(pose.x + 0.08, 12);
    expect(left?.position[1]).toBe(pose.y);
  });

  test('draws nothing for no dice', () => {
    expect(rollFrames([], 0)).toEqual([]);
  });
});

describe('shakeFrames', () => {
  test('is a pure function of the time, near the middle of the zone', () => {
    expect(shakeFrames(6, 120)).toEqual(shakeFrames(6, 120));
    expect(shakeFrames(6, 120)).not.toEqual(shakeFrames(6, 130));
    const [frame] = shakeFrames(8, 1000);
    expect(frame?.sides).toBe(8);
    expect(frame?.labels).toBe('number');
    expect(Math.abs((frame?.position[0] ?? 0) - 0.5)).toBeLessThanOrEqual(0.04);
    expect(Math.abs((frame?.position[1] ?? 0) - 0.5)).toBeLessThanOrEqual(0.03);
    expect(frame?.position[2]).toBeGreaterThanOrEqual(0.35);
    expect(frame?.position[2]).toBeLessThanOrEqual(0.45);
    expect(Math.hypot(...(frame?.orientation ?? [0, 0, 0, 0]))).toBeCloseTo(1, 9);
  });

  test('rattles to known positions and tilts', () => {
    const [first] = shakeFrames(6, 1000);
    expect(first?.position[0]).toBeCloseTo(0.537925278805, 9);
    expect(first?.position[1]).toBeCloseTo(0.500551027215, 9);
    expect(first?.position[2]).toBeCloseTo(0.448898711672, 9);
    const expectedFirst = [-0.196738424964, -0.210622894427, -0.043318264135, 0.956585341973];
    for (const [i, value] of expectedFirst.entries())
      expect(first?.orientation[i]).toBeCloseTo(value, 9);
    const [second] = shakeFrames(6, 2345);
    expect(second?.position[0]).toBeCloseTo(0.520788872729, 9);
    expect(second?.position[1]).toBeCloseTo(0.507798947453, 9);
    expect(second?.position[2]).toBeCloseTo(0.437114, 9);
    const expectedSecond = [0.169366203126, -0.329158945586, 0.060137674626, 0.927012911383];
    for (const [i, value] of expectedSecond.entries())
      expect(second?.orientation[i]).toBeCloseTo(value, 9);
  });

  test('starts at rest at the middle of the hand', () => {
    const [frame] = shakeFrames(4, 0);
    expect(frame?.position).toEqual([0.5, 0.5, 0.35]);
    expect(frame?.orientation).toEqual([0, 0, 0, 1]);
  });
});

describe('playRoll', () => {
  const diceOf = () => [{ sides: 6 as const, value: 4, seed: 3, labels: 'number' as const }];

  test('draws every frame, ends on the last pose and calls done once', () => {
    const { renderer, drawn } = fakeRenderer();
    const clock = fakeLoop();
    const done = vi.fn();
    const dice = diceOf();
    playRoll(renderer, dice, clock.loop, done);
    clock.tick(5000);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toEqual(rollFrames(dice, 0));
    expect(done).not.toHaveBeenCalled();
    clock.tick(5800);
    expect(drawn[1]).toEqual(rollFrames(dice, 800));
    clock.tick(6599);
    expect(drawn[2]).toEqual(rollFrames(dice, 1599));
    expect(done).not.toHaveBeenCalled();
    clock.tick(6600);
    expect(drawn[3]).toEqual(rollFrames(dice, 1600));
    expect(done).toHaveBeenCalledTimes(1);
    expect(clock.pending.size).toBe(0);
  });

  test('stops at the fixed duration even after a long pause', () => {
    const { renderer, drawn } = fakeRenderer();
    const clock = fakeLoop();
    const done = vi.fn();
    const dice = diceOf();
    playRoll(renderer, dice, clock.loop, done);
    clock.tick(0);
    clock.tick(60000);
    expect(drawn[1]).toEqual(rollFrames(dice, ROLL_DURATION_MS));
    expect(done).toHaveBeenCalledTimes(1);
  });

  test('can be stopped before it ends, and then never calls done', () => {
    const { renderer, drawn } = fakeRenderer();
    const clock = fakeLoop();
    const done = vi.fn();
    const stop = playRoll(renderer, diceOf(), clock.loop, done);
    clock.tick(100);
    stop();
    expect(clock.pending.size).toBe(0);
    clock.tick(5000);
    expect(drawn).toHaveLength(1);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('playShake', () => {
  test('shakes until stopped, from its own start', () => {
    const { renderer, drawn } = fakeRenderer();
    const clock = fakeLoop();
    const stop = playShake(renderer, 12, clock.loop);
    clock.tick(300);
    clock.tick(450);
    clock.tick(100000);
    expect(drawn).toEqual([shakeFrames(12, 0), shakeFrames(12, 150), shakeFrames(12, 99700)]);
    stop();
    expect(clock.pending.size).toBe(0);
  });
});
