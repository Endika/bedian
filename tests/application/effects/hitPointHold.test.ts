import { describe, expect, test } from 'vitest';
import type { HpMark } from '../../../src/application/board/table/hitPointBars';
import {
  HOLD_HP_MS,
  type HoldInput,
  type HoldState,
  holdBars,
  NOTHING_HELD,
  releaseAt,
} from '../../../src/application/effects/hitPointHold';
import type { HpState } from '../../../src/domain/board/hitPoints';

const mark = (current: number, over: Partial<HpMark> = {}): HpMark => ({
  id: 'goblin',
  x: 6,
  y: 1,
  size: 1,
  state: current >= 10 ? 'unhurt' : current > 5 ? 'hurt' : current > 0 ? 'bloodied' : 'down',
  numbers: { current, max: 10 },
  text: `${current}`,
  ...over,
});
const unknown = (state: HpState): HpMark => mark(10, { state, numbers: null });

const input = (over: Partial<HoldInput> = {}): HoldInput => ({
  now: 1000,
  on: true,
  landed: new Map(),
  ...over,
});

/** The marks and the state after each look in turn. */
function looks(steps: readonly { marks: readonly HpMark[]; at?: Partial<HoldInput> }[]) {
  let state: HoldState = NOTHING_HELD;
  return steps.map(({ marks, at }) => {
    const done = holdBars(state, marks, input(at));
    state = done.state;
    return done;
  });
}

const currents = (marks: readonly HpMark[]) => marks.map(({ numbers }) => numbers?.current);

describe('the bar of a creature that is hurt', () => {
  test('is drawn as it comes the first time it is seen', () => {
    expect(currents(looks([{ marks: [mark(7)] }])[0]?.marks ?? [])).toEqual([7]);
  });

  test('waits at what it showed until the blow lands, and drops with it', () => {
    const [, wait, land] = looks([
      { marks: [mark(10)] },
      { marks: [mark(4)], at: { now: 1100 } },
      { marks: [mark(4)], at: { now: 1500, landed: new Map([['goblin', 1]]) } },
    ]);
    expect(currents(wait?.marks ?? [])).toEqual([10]);
    expect(currents(land?.marks ?? [])).toEqual([4]);
  });

  test('keeps waiting while nothing lands, and is let go at the cap and not before', () => {
    const [, one, early, late] = looks([
      { marks: [mark(10)] },
      { marks: [mark(4)], at: { now: 1000 } },
      { marks: [mark(4)], at: { now: 1000 + HOLD_HP_MS - 1 } },
      { marks: [mark(4)], at: { now: 1000 + HOLD_HP_MS } },
    ]);
    expect(currents(one?.marks ?? [])).toEqual([10]);
    expect(currents(early?.marks ?? [])).toEqual([10]);
    expect(currents(late?.marks ?? [])).toEqual([4]);
  });

  test('does not wait when a blow had landed on its creature before the bar changed', () => {
    const [, drop] = looks([
      { marks: [mark(10)] },
      { marks: [mark(4)], at: { landed: new Map([['goblin', 1]]) } },
    ]);
    expect(currents(drop?.marks ?? [])).toEqual([4]);
  });

  test('pays only one drop for each blow: the next waits', () => {
    const landed = new Map([['goblin', 1]]);
    const [, , again] = looks([
      { marks: [mark(10)] },
      { marks: [mark(7)], at: { landed } },
      { marks: [mark(3)], at: { landed } },
    ]);
    expect(currents(again?.marks ?? [])).toEqual([7]);
  });

  test('is let go by the blow that lands, which pays for that drop alone: the next one waits again', () => {
    const [, , , after, next] = looks([
      { marks: [mark(10)] },
      { marks: [mark(7)] },
      { marks: [mark(7)], at: { landed: new Map([['goblin', 1]]) } },
      { marks: [mark(7)], at: { landed: new Map([['goblin', 1]]) } },
      { marks: [mark(2)], at: { landed: new Map([['goblin', 1]]) } },
    ]);
    expect(currents(after?.marks ?? [])).toEqual([7]);
    expect(currents(next?.marks ?? [])).toEqual([7]);
  });

  test('owes nothing for a drop that was let go at the cap: the next blow explains the next drop', () => {
    const [, , , , next] = looks([
      { marks: [mark(10)] },
      { marks: [mark(7)], at: { now: 1000 } },
      { marks: [mark(7)], at: { now: 1000 + HOLD_HP_MS } },
      { marks: [mark(7)], at: { now: 4000, landed: new Map([['goblin', 1]]) } },
      { marks: [mark(2)], at: { now: 4100, landed: new Map([['goblin', 1]]) } },
    ]);
    expect(currents(next?.marks ?? [])).toEqual([2]);
  });

  test('is let go at once when it is no longer lower than it was, as when it is healed in the meantime', () => {
    const [, wait, healed] = looks([
      { marks: [mark(8)] },
      { marks: [mark(4)] },
      { marks: [mark(9)] },
    ]);
    expect(currents(wait?.marks ?? [])).toEqual([8]);
    expect(currents(healed?.marks ?? [])).toEqual([9]);
    expect(
      releaseAt(
        looks([{ marks: [mark(8)] }, { marks: [mark(4)] }, { marks: [mark(9)] }])[2]?.state ??
          NOTHING_HELD,
      ),
    ).toBeNull();
  });

  test('keeps its place on the board while it waits, and shows the new one when the move goes with the loss', () => {
    const [, moved] = looks([{ marks: [mark(10)] }, { marks: [mark(4, { x: 9, y: 2, size: 2 })] }]);
    expect(moved?.marks[0]).toMatchObject({ x: 9, y: 2, size: 2, numbers: { current: 10 } });
  });

  test('is a loss of state alone for whoever is told no numbers, which waits as well', () => {
    const [, wait] = looks([{ marks: [unknown('unhurt')] }, { marks: [unknown('bloodied')] }]);
    expect(wait?.marks[0]?.state).toBe('unhurt');
    const [, same] = looks([{ marks: [unknown('bloodied')] }, { marks: [unknown('bloodied')] }]);
    expect(same?.marks[0]?.state).toBe('bloodied');
  });

  test('waits for a loss of numbers within the same state', () => {
    const [, wait] = looks([{ marks: [mark(8)] }, { marks: [mark(6)] }]);
    expect(currents(wait?.marks ?? [])).toEqual([8]);
  });

  test('lets a blow that landed during a wait explain the next drop, after a heal let the bar go', () => {
    const landed = new Map([['goblin', 1]]);
    const [, , healed, drop] = looks([
      { marks: [mark(8)] },
      { marks: [mark(4)] },
      { marks: [mark(9)], at: { landed } },
      { marks: [mark(3)], at: { landed } },
    ]);
    expect(currents(healed?.marks ?? [])).toEqual([9]);
    expect(currents(drop?.marks ?? [])).toEqual([3]);
  });

  test('has a numbers loss judged by the number, and a drop that is not a loss is drawn at once', () => {
    const [, gain] = looks([{ marks: [mark(4)] }, { marks: [mark(8)] }]);
    expect(currents(gain?.marks ?? [])).toEqual([8]);
    const [, hidden] = looks([
      { marks: [unknown('hurt')] },
      { marks: [mark(2, { state: 'hurt' })] },
    ]);
    expect(hidden?.marks[0]?.numbers?.current).toBe(2);
    const [, other] = looks([
      { marks: [mark(8, { state: 'hurt' })] },
      { marks: [unknown('hurt')] },
    ]);
    expect(other?.marks[0]?.numbers).toBeNull();
  });

  test('waits for nothing when bars are not held, and lets go of one that waits', () => {
    const [, off] = looks([{ marks: [mark(10)] }, { marks: [mark(4)], at: { on: false } }]);
    expect(currents(off?.marks ?? [])).toEqual([4]);
    const [, , release] = looks([
      { marks: [mark(10)] },
      { marks: [mark(4)] },
      { marks: [mark(4)], at: { on: false } },
    ]);
    expect(currents(release?.marks ?? [])).toEqual([4]);
  });

  test('is forgotten when its creature leaves the board, and one that comes is drawn as it is', () => {
    const [, gone, back] = looks([{ marks: [mark(10)] }, { marks: [] }, { marks: [mark(4)] }]);
    expect(gone?.marks).toEqual([]);
    expect(currents(back?.marks ?? [])).toEqual([4]);
  });

  test('is each its own: one that waits does not hold another', () => {
    const other = (current: number) => mark(current, { id: 'orc' });
    const [, two] = looks([{ marks: [mark(10), other(10)] }, { marks: [mark(4), other(10)] }]);
    expect(two?.marks.map(({ id, numbers }) => [id, numbers?.current])).toEqual([
      ['goblin', 10],
      ['orc', 10],
    ]);
    const [, landed] = looks([
      { marks: [mark(10), other(10)] },
      { marks: [mark(4), other(5)], at: { landed: new Map([['orc', 1]]) } },
    ]);
    expect(landed?.marks.map(({ id, numbers }) => [id, numbers?.current])).toEqual([
      ['goblin', 10],
      ['orc', 5],
    ]);
  });
});

describe('when the first bar that waits is let go', () => {
  test('is the cap after it began, and never when none waits', () => {
    expect(releaseAt(NOTHING_HELD)).toBeNull();
    const [, wait] = looks([{ marks: [mark(10)] }, { marks: [mark(4)], at: { now: 4000 } }]);
    expect(releaseAt(wait?.state ?? NOTHING_HELD)).toBe(4000 + HOLD_HP_MS);
    const [, , two] = looks([
      { marks: [mark(10), mark(10, { id: 'orc' })] },
      { marks: [mark(4), mark(10, { id: 'orc' })], at: { now: 5000 } },
      { marks: [mark(4), mark(3, { id: 'orc' })], at: { now: 5200 } },
    ]);
    expect(releaseAt(two?.state ?? NOTHING_HELD)).toBe(5000 + HOLD_HP_MS);
    const [, plain] = looks([{ marks: [mark(4)] }, { marks: [mark(4)] }]);
    expect(releaseAt(plain?.state ?? NOTHING_HELD)).toBeNull();
  });
});
