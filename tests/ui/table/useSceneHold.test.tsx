import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import { HOLD_CAP_MS, useSceneHold } from '../../../src/ui/table/useSceneHold';
import { attack, effect, goblin, orc } from '../../application/effects/lines';

type Props = { fresh: readonly GameEvent[]; asGm?: boolean; active?: boolean };
type Held = ReturnType<typeof useSceneHold>;

let latest: Held;

function Probe({ fresh, asGm = false, active = true }: Props) {
  latest = useSceneHold({ fresh, asGm, active });
  return null;
}

const fight = (rollId: string, seq: number): GameEvent[] => [
  attack({ rollId }, { seq }),
  effect({ amount: 4 }, { seq: seq + 1 }),
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the lines the chat waits for', () => {
  test('are those of the fights that arrived, until their blow lands', () => {
    const { rerender } = render(<Probe fresh={[]} />);
    expect([...latest.withheld]).toEqual([]);
    rerender(<Probe fresh={[...fight('a', 1), ...fight('b', 3)]} />);
    expect([...latest.withheld]).toEqual([1, 2, 3, 4]);
    expect([...latest.waiting]).toEqual(['a', 'b']);
    act(() => latest.tell(['a']));
    expect([...latest.withheld]).toEqual([3, 4]);
    expect([...latest.waiting]).toEqual(['b']);
  });

  test('are also those of the heals, the falls and the areas, which no die has to wait for', () => {
    const lines = [
      effect({ what: 'heal', who: goblin }, { seq: 1 }),
      effect({ what: 'down', who: orc }, { seq: 2 }),
      effect({ who: goblin, damageTypeId: 'fire' }, { seq: 3 }),
      effect({ who: orc, damageTypeId: 'fire' }, { seq: 4 }),
      ...fight('a', 5),
    ];
    render(<Probe fresh={lines} />);
    expect([...latest.withheld]).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...latest.waiting]).toEqual(['a']);
  });

  test('wait no longer than the cap, each from its own arrival', () => {
    const { rerender } = render(<Probe fresh={fight('a', 1)} />);
    act(() => {
      vi.advanceTimersByTime(HOLD_CAP_MS - 1000);
    });
    rerender(<Probe fresh={[...fight('a', 1), ...fight('b', 3)]} />);
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect([...latest.waiting]).toEqual(['a', 'b']);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect([...latest.waiting]).toEqual(['b']);
    act(() => {
      vi.advanceTimersByTime(HOLD_CAP_MS - 1001);
    });
    expect([...latest.waiting]).toEqual(['b']);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect([...latest.waiting]).toEqual([]);
  });

  test('are none while the board is not there to tell the fight', () => {
    const { rerender } = render(<Probe fresh={fight('a', 1)} active={false} />);
    expect([...latest.withheld]).toEqual([]);
    expect([...latest.waiting]).toEqual([]);
    rerender(<Probe fresh={fight('a', 1)} active />);
    expect([...latest.withheld]).toEqual([1, 2]);
  });

  test('are only the lines the viewer reads', () => {
    const lines = [
      attack({ rollId: 'm' }, { seq: 1, visibility: 'gm' }),
      attack({ rollId: 'p' }, { seq: 2 }),
    ];
    render(<Probe fresh={lines} />);
    expect([...latest.withheld]).toEqual([2]);
    cleanup();
    render(<Probe fresh={lines} asGm />);
    expect([...latest.withheld]).toEqual([1, 2]);
  });

  test('telling a scene again, or one that is told, changes nothing', () => {
    render(<Probe fresh={fight('a', 1)} />);
    act(() => latest.tell(['a']));
    const before = latest.waiting;
    act(() => latest.tell(['a']));
    expect(latest.waiting).toBe(before);
  });

  test('stop their timers when the table is left', () => {
    const { unmount } = render(<Probe fresh={fight('a', 1)} />);
    unmount();
    vi.runOnlyPendingTimers();
    expect(vi.getTimerCount()).toBe(0);
    expect([...latest.waiting]).toEqual(['a']);
  });
});

describe('the blows that have landed', () => {
  test('are counted for each creature once the scenes that hit it are told', () => {
    const lines = [
      ...fight('a', 1),
      ...fight('b', 3),
      attack({ rollId: 'c', outcome: 'miss', target: orc }, { seq: 5 }),
    ];
    render(<Probe fresh={lines} />);
    expect([...latest.landed]).toEqual([]);
    act(() => latest.tell(['a', 'c']));
    expect([...latest.landed]).toEqual([['goblin', 1]]);
    act(() => latest.tell(['b']));
    expect([...latest.landed]).toEqual([['goblin', 2]]);
  });
});
