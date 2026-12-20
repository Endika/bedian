import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { HpMark } from '../../../src/application/board/table/hitPointBars';
import { HOLD_HP_MS } from '../../../src/application/effects/hitPointHold';
import { type Blows, useHeldHitPoints } from '../../../src/ui/board/useHeldHitPoints';

const mark = (current: number): HpMark => ({
  id: 'goblin',
  x: 1,
  y: 1,
  size: 1,
  state: current >= 10 ? 'unhurt' : 'bloodied',
  numbers: { current, max: 10 },
  text: `${current}`,
});

let drawn: HpMark[] = [];

function Probe({ marks, blows }: { marks: readonly HpMark[]; blows: Blows | undefined }) {
  drawn = useHeldHitPoints(marks, blows);
  return null;
}

const current = () => drawn.map(({ numbers }) => numbers?.current);
const fight = (landed: [string, number][] = []): Blows => ({ landed: new Map(landed) });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the bars of the board', () => {
  test('are drawn as they come when the fight is not drawn on this screen', () => {
    const { rerender } = render(<Probe marks={[mark(10)]} blows={undefined} />);
    rerender(<Probe marks={[mark(3)]} blows={undefined} />);
    expect(current()).toEqual([3]);
  });

  test('wait for the blow, and drop with it', () => {
    const { rerender } = render(<Probe marks={[mark(10)]} blows={fight()} />);
    rerender(<Probe marks={[mark(3)]} blows={fight()} />);
    expect(current()).toEqual([10]);
    rerender(<Probe marks={[mark(3)]} blows={fight([['goblin', 1]])} />);
    expect(current()).toEqual([3]);
  });

  test('wait for the clock when no blow comes, and drop on their own after it', () => {
    const { rerender } = render(<Probe marks={[mark(10)]} blows={fight()} />);
    rerender(<Probe marks={[mark(3)]} blows={fight()} />);
    act(() => {
      vi.advanceTimersByTime(HOLD_HP_MS - 1);
    });
    expect(current()).toEqual([10]);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(current()).toEqual([3]);
  });

  test('leave no timer behind when they are let go by the blow, and keep one while they wait', () => {
    const { rerender } = render(<Probe marks={[mark(10)]} blows={fight()} />);
    rerender(<Probe marks={[mark(3)]} blows={fight()} />);
    rerender(<Probe marks={[mark(3)]} blows={fight([['goblin', 1]])} />);
    expect(vi.getTimerCount()).toBe(0);
    rerender(<Probe marks={[mark(1)]} blows={fight([['goblin', 1]])} />);
    expect(vi.getTimerCount()).toBe(1);
  });
});
