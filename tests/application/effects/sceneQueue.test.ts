import { describe, expect, test } from 'vitest';
import {
  admit,
  EMPTY_QUEUE,
  enqueue,
  holdFor,
  MAX_WAITING,
  waitFor,
} from '../../../src/application/effects/sceneQueue';
import type {
  AreaScene,
  AttackScene,
  FallScene,
  Scene,
} from '../../../src/application/effects/scenes';
import { aria, goblin } from './lines';

const scene = (id: string): AttackScene => ({
  kind: 'attack',
  id,
  truth: false,
  by: aria,
  target: goblin,
  range: 'melee',
  damageTypeId: undefined,
  verdict: 'hit',
  amount: 1,
  seqs: [1],
});

const ids = (scenes: readonly Scene[]) => scenes.map(({ id }) => id);
const many = (count: number) => Array.from({ length: count }, (_, index) => scene(`s${index + 1}`));

describe('the scenes that wait', () => {
  test('wait in the order they came', () => {
    const queue = enqueue(enqueue(EMPTY_QUEUE, many(2)), [scene('s3')]);
    expect(ids(queue.waiting)).toEqual(['s1', 's2', 's3']);
  });

  test('are eight at most, and the newest are the ones kept', () => {
    expect(MAX_WAITING).toBe(8);
    expect(enqueue(EMPTY_QUEUE, many(8)).waiting).toHaveLength(8);
    const queue = enqueue(EMPTY_QUEUE, many(9));
    expect(ids(queue.waiting)).toEqual(['s2', 's3', 's4', 's5', 's6', 's7', 's8', 's9']);
    expect(ids(enqueue(queue, [scene('s10')]).waiting)).toEqual([
      's3',
      's4',
      's5',
      's6',
      's7',
      's8',
      's9',
      's10',
    ]);
  });

  test('keep the time from which the next may start', () => {
    expect(enqueue(holdFor(EMPTY_QUEUE, 100, 50), many(1)).openAt).toBe(150);
  });
});

describe('the scene that starts', () => {
  test('is the first that waited, and it is alone when none waits behind it', () => {
    const turn = admit(enqueue(EMPTY_QUEUE, many(1)), 0, false);
    expect(turn?.scene.id).toBe('s1');
    expect(turn?.short).toBe(false);
    expect(turn?.queue.waiting).toEqual([]);
  });

  test('is short when another waits behind it', () => {
    const turn = admit(enqueue(EMPTY_QUEUE, many(2)), 0, false);
    expect(turn?.scene.id).toBe('s1');
    expect(turn?.short).toBe(true);
    expect(ids(turn?.queue.waiting ?? [])).toEqual(['s2']);
  });

  test('is none when none waits', () => {
    expect(admit(EMPTY_QUEUE, 0, false)).toBeNull();
  });

  test('is none while something holds it back, a die in the air, however long ago it was due', () => {
    expect(admit(enqueue(EMPTY_QUEUE, many(1)), 10_000, true)).toBeNull();
  });

  test('is none before the time of the previous gap, and is the moment that time comes', () => {
    const queue = holdFor(enqueue(EMPTY_QUEUE, many(1)), 1000, 340);
    expect(admit(queue, 1339, false)).toBeNull();
    expect(admit(queue, 1340, false)?.scene.id).toBe('s1');
    expect(admit(queue, 1341, false)?.scene.id).toBe('s1');
  });

  test('keeps the time from which the next may start', () => {
    const queue = holdFor(enqueue(EMPTY_QUEUE, many(2)), 1000, 340);
    expect(admit(queue, 1400, false)?.queue.openAt).toBe(1340);
  });
});

describe('the time to wait', () => {
  test('is none when no scene waits', () => {
    expect(waitFor(EMPTY_QUEUE, 0)).toBeNull();
    expect(waitFor(holdFor(EMPTY_QUEUE, 0, 500), 0)).toBeNull();
  });

  test('is what is left of the gap', () => {
    const queue = holdFor(enqueue(EMPTY_QUEUE, many(1)), 1000, 340);
    expect(waitFor(queue, 1100)).toBe(240);
    expect(waitFor(queue, 1340)).toBe(0);
  });

  test('is none to wait once the gap is over', () => {
    const queue = holdFor(enqueue(EMPTY_QUEUE, many(1)), 1000, 340);
    expect(waitFor(queue, 5000)).toBe(0);
  });

  test('is nothing to wait for a scene that has no gap before it', () => {
    expect(waitFor(enqueue(EMPTY_QUEUE, many(1)), 700)).toBe(0);
  });
});

describe('the fall that ends a blow', () => {
  const fall = (id: string, tokenId: string): FallScene => ({
    kind: 'fall',
    id,
    truth: false,
    who: { tokenId, name: 'X' },
    seqs: [1],
  });
  const strike = (target: string | null): Scene => ({
    ...scene('hit'),
    target: target === null ? null : { tokenId: target, name: 'X' },
  });
  const burst = (...hit: string[]): AreaScene => ({
    kind: 'area',
    id: 'area',
    truth: false,
    by: null,
    damageTypeId: 'fire',
    cells: null,
    hits: hit.map((tokenId) => ({ who: { tokenId, name: 'X' }, amount: 1 })),
    seqs: [1],
  });
  const shortOf = (first: Scene, ...after: Scene[]) =>
    admit(enqueue(EMPTY_QUEUE, [first, ...after]), 0, false)?.short;

  test('does not make the blow short when it is the fall of the creature it strikes', () => {
    expect(shortOf(strike('orc'), fall('f', 'orc'))).toBe(false);
    expect(shortOf(burst('orc', 'goblin'), fall('f', 'goblin'))).toBe(false);
  });

  test('does when it is the fall of another creature, or comes after something else', () => {
    expect(shortOf(strike('orc'), fall('f', 'goblin'))).toBe(true);
    expect(shortOf(strike(null), fall('f', 'goblin'))).toBe(true);
    expect(shortOf(burst('orc', 'ogre'), fall('f', 'goblin'))).toBe(true);
    expect(shortOf(strike('orc'), fall('f', 'orc'), scene('next'))).toBe(true);
    expect(shortOf(strike('orc'), scene('next'))).toBe(true);
  });

  test('does not spare what is not a blow: a fall that waits behind a fall makes it short', () => {
    expect(shortOf(fall('a', 'orc'), fall('b', 'orc'))).toBe(true);
  });
});
