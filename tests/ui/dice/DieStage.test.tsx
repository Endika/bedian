import { act, cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  type DieFrame,
  type DieRenderer,
  type FrameLoop,
  rollFrames,
  shakeFrames,
} from '../../../src/application/dice/dieScene';
import { ROLL_DURATION_MS } from '../../../src/application/dice/posePath';
import { DieStage, type LoadRenderer } from '../../../src/ui/dice/DieStage';
import { rollMessage } from './fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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
      act(() => {
        for (const callback of callbacks) callback(now);
      });
    },
  };
}

function setup() {
  const { renderer, drawn } = fakeRenderer();
  const clock = fakeLoop();
  const loadRenderer = vi.fn<LoadRenderer>(async () => renderer);
  return { renderer, drawn, clock, loadRenderer };
}

const props = (extra: Partial<Parameters<typeof DieStage>[0]> = {}) => ({
  roll: null,
  waiting: false,
  waitingSides: 20,
  onSettled: () => {},
  ...extra,
});

function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reduced, addEventListener: () => {}, removeEventListener: () => {} })),
  );
}

describe('the 3D die', () => {
  test('stays quiet and loads nothing until there is something to show', () => {
    const { loadRenderer, clock } = setup();
    render(<DieStage {...props({ loadRenderer, loop: clock.loop })} />);
    expect(loadRenderer).not.toHaveBeenCalled();
    expect(screen.getByText('La mesa espera tu tirada.')).toBeTruthy();
    expect(clock.pending.size).toBe(0);
  });

  test('the canvas is decoration: aria-hidden and out of the accessibility tree', () => {
    const { loadRenderer, clock } = setup();
    const { container } = render(<DieStage {...props({ loadRenderer, loop: clock.loop })} />);
    const canvas = container.querySelector('canvas');
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.hasAttribute('hidden')).toBe(false);
  });

  test('loads on first use with its own canvas, and only once', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(loadRenderer).toHaveBeenCalledTimes(1));
    expect(loadRenderer.mock.calls[0]?.[0]).toBe(view.container.querySelector('canvas'));
    await waitFor(() => expect(clock.pending.size).toBe(1));
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop, roll: rollMessage() })} />);
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    expect(loadRenderer).toHaveBeenCalledTimes(1);
    expect(drawn).toEqual([]);
  });

  test('shakes the die of the request while the server answers', async () => {
    const { loadRenderer, clock, drawn } = setup();
    render(
      <DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true, waitingSides: 8 })} />,
    );
    await waitFor(() => expect(clock.pending.size).toBe(1));
    clock.tick(100);
    clock.tick(160);
    expect(drawn).toEqual([shakeFrames(8, 0), shakeFrames(8, 60)]);
  });

  test('plays the roll from the seed, settles at the end and shows the number', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const onSettled = vi.fn();
    const roll = rollMessage({ animSeed: 777 });
    render(<DieStage {...props({ loadRenderer, loop: clock.loop, roll, onSettled })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    const stage = rollFrames([{ sides: 20, value: 14, seed: 777, labels: 'number' }], 0);
    clock.tick(1000);
    expect(drawn[0]).toEqual(stage);
    expect(onSettled).not.toHaveBeenCalled();
    expect(document.querySelector('.stage-readout')).toBeNull();
    clock.tick(1000 + ROLL_DURATION_MS);
    expect(drawn[1]).toEqual(
      rollFrames([{ sides: 20, value: 14, seed: 777, labels: 'number' }], ROLL_DURATION_MS),
    );
    expect(onSettled).toHaveBeenCalledTimes(1);
    const readout = document.querySelector('.stage-readout');
    expect(readout?.textContent).toBe('14');
    expect(readout?.getAttribute('aria-hidden')).toBe('true');
  });

  test('animates the main die only: the first one kept', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const roll = rollMessage({
      dice: [
        { term: 0, sides: 20, value: 3, discarded: true },
        { term: 0, sides: 20, value: 18, discarded: false },
      ],
      total: 18,
    });
    render(<DieStage {...props({ loadRenderer, loop: clock.loop, roll })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    clock.tick(0);
    expect(drawn[0]).toHaveLength(1);
    clock.tick(0);
    clock.tick(5000);
    clock.tick(5000 + ROLL_DURATION_MS);
    expect(document.querySelector('.stage-readout')?.textContent).toBe('18');
  });

  test('plays a d100 as two d10', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const roll = rollMessage({
      spec: '1d100',
      dice: [{ term: 0, sides: 100, value: 57, discarded: false }],
      total: 57,
    });
    render(<DieStage {...props({ loadRenderer, loop: clock.loop, roll })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    clock.tick(0);
    expect(drawn[0]?.map((frame) => frame.sides)).toEqual([10, 10]);
  });

  test('uses the flat die for a die it has no model of, keeping the canvas hidden', async () => {
    const { loadRenderer, clock } = setup();
    const roll = rollMessage({
      dice: [{ term: 0, sides: 3, value: 2, discarded: false }],
      total: 2,
    });
    const onSettled = vi.fn();
    const { container } = render(
      <DieStage {...props({ loadRenderer, loop: clock.loop, roll, onSettled })} />,
    );
    expect(container.querySelector('.flat-die-sides')?.textContent).toBe('d3');
    expect(container.querySelector('.flat-die-value')?.textContent).toBe('2');
    expect(container.querySelector('canvas')?.hasAttribute('hidden')).toBe(true);
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(clock.pending.size).toBe(0);
  });

  test('uses the flat die to wait when the die that shakes has no model', async () => {
    const { loadRenderer, clock } = setup();
    const { container } = render(
      <DieStage
        {...props({ loadRenderer, loop: clock.loop, waiting: true, waitingSides: 1000 })}
      />,
    );
    expect(container.querySelector('.flat-die')?.getAttribute('data-waiting')).toBe('true');
    expect(container.querySelector('.flat-die-sides')?.textContent).toBe('d1000');
    expect(container.querySelector('canvas')?.hasAttribute('hidden')).toBe(true);
  });

  test('uses the flat die for a roll without dice and settles anyway', async () => {
    const { loadRenderer, clock } = setup();
    const onSettled = vi.fn();
    const { container } = render(
      <DieStage
        {...props({
          loadRenderer,
          loop: clock.loop,
          roll: rollMessage({ dice: [], total: 7 }),
          onSettled,
        })}
      />,
    );
    expect(container.querySelector('.flat-die-value')?.textContent).toBe('7');
    expect(container.querySelector('.flat-die-sides')?.textContent).toBe('d20');
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
  });

  test('a roll that arrives replaces the shake', async () => {
    const { loadRenderer, clock, drawn, renderer } = setup();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop, roll: rollMessage() })} />);
    expect(clock.pending.size).toBe(1);
    clock.tick(0);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toEqual(
      rollFrames([{ sides: 20, value: 14, seed: 1234, labels: 'number' }], 0),
    );
    expect(renderer.dispose).not.toHaveBeenCalled();
  });

  test('has nothing to play once the table is idle again', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop })} />);
    expect(clock.pending.size).toBe(0);
    expect(drawn).toEqual([]);
    expect(screen.getByText('La mesa espera tu tirada.')).toBeTruthy();
  });

  test('stops playing and frees the renderer when it leaves', async () => {
    const { loadRenderer, clock, renderer } = setup();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    act(() => view.unmount());
    expect(clock.pending.size).toBe(0);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
  });

  test('frees a renderer that finished loading after the stage left', async () => {
    const { renderer, clock } = setup();
    let finish: (value: DieRenderer) => void = () => {};
    const loadRenderer: LoadRenderer = () => new Promise((resolve) => (finish = resolve));
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    act(() => view.unmount());
    await act(async () => finish(renderer));
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(clock.pending.size).toBe(0);
  });

  test('the readout stays for the roll that landed, not for the next one', async () => {
    const { loadRenderer, clock } = setup();
    const view = render(
      <DieStage {...props({ loadRenderer, loop: clock.loop, roll: rollMessage() })} />,
    );
    await waitFor(() => expect(clock.pending.size).toBe(1));
    clock.tick(0);
    clock.tick(ROLL_DURATION_MS);
    expect(document.querySelector('.stage-readout')?.textContent).toBe('14');
    view.rerender(
      <DieStage
        {...props({ loadRenderer, loop: clock.loop, roll: rollMessage({ id: 'roll-2' }) })}
      />,
    );
    expect(document.querySelector('.stage-readout')).toBeNull();
  });

  test('does not play again when it only re-renders with the same roll', async () => {
    const { loadRenderer, clock, drawn } = setup();
    const roll = rollMessage();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, roll })} />);
    await waitFor(() => expect(clock.pending.size).toBe(1));
    clock.tick(0);
    clock.tick(ROLL_DURATION_MS);
    const count = drawn.length;
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop, roll })} />);
    expect(drawn).toHaveLength(count);
    expect(clock.pending.size).toBe(0);
  });
});

describe('sizing', () => {
  function sizeCanvas(width: number, height: number) {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
  }

  test('fits the renderer to the canvas and follows it when it changes', async () => {
    sizeCanvas(600, 400);
    const observers: {
      callback: () => void;
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        callback: () => void;
        constructor(callback: () => void) {
          this.callback = callback;
          observers.push(this);
        }
      },
    );
    const { loadRenderer, clock, renderer } = setup();
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(renderer.resize).toHaveBeenCalledWith(600, 400));
    expect(observers).toHaveLength(1);
    expect(observers[0]?.observe).toHaveBeenCalledWith(view.container.querySelector('canvas'));
    sizeCanvas(300, 200);
    observers[0]?.callback();
    expect(renderer.resize).toHaveBeenLastCalledWith(300, 200);
    act(() => view.unmount());
    expect(observers[0]?.disconnect).toHaveBeenCalledTimes(1);
  });

  test('fits once without a resize observer', async () => {
    sizeCanvas(640, 427);
    vi.stubGlobal('ResizeObserver', undefined);
    const { loadRenderer, clock, renderer } = setup();
    render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    await waitFor(() => expect(renderer.resize).toHaveBeenCalledWith(640, 427));
    expect(renderer.resize).toHaveBeenCalledTimes(1);
  });

  test('does not resize to nothing when the canvas has no size yet', async () => {
    const { loadRenderer, clock, renderer } = setup();
    vi.stubGlobal('ResizeObserver', undefined);
    for (const [w, h] of [
      [0, 300],
      [300, 0],
      [0, 0],
    ] as const) {
      sizeCanvas(w, h);
      cleanup();
      render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
      await waitFor(() => expect(clock.pending.size).toBeGreaterThan(0));
    }
    expect(renderer.resize).not.toHaveBeenCalled();
  });
});

describe('the flat die', () => {
  test('takes over when WebGL cannot be created, and still settles', async () => {
    const onSettled = vi.fn();
    const loadRenderer: LoadRenderer = async () => {
      throw new Error('Error creating WebGL context.');
    };
    const view = render(<DieStage {...props({ loadRenderer, waiting: true })} />);
    await waitFor(() => expect(document.querySelector('canvas')).toBeNull());
    expect(document.querySelector('.flat-die')?.getAttribute('data-waiting')).toBe('true');
    view.rerender(<DieStage {...props({ loadRenderer, roll: rollMessage(), onSettled })} />);
    expect(document.querySelector('.flat-die-value')?.textContent).toBe('14');
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(loadRenderer).toBeDefined();
  });

  test('is what real jsdom gives, where creating WebGL throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSettled = vi.fn();
    render(<DieStage {...props({ roll: rollMessage({ total: 9 }), onSettled })} />);
    await waitFor(() => expect(document.querySelector('canvas')).toBeNull(), { timeout: 5000 });
    expect(document.querySelector('.flat-die-value')?.textContent).toBe('14');
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
  });

  test('is used straight away with prefers-reduced-motion, and WebGL is never asked for', async () => {
    stubReducedMotion(true);
    const { loadRenderer, clock } = setup();
    const onSettled = vi.fn();
    const { container } = render(
      <DieStage {...props({ loadRenderer, loop: clock.loop, roll: rollMessage(), onSettled })} />,
    );
    expect(container.querySelector('canvas')).toBeNull();
    expect(container.querySelector('.flat-die-value')?.textContent).toBe('14');
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(loadRenderer).not.toHaveBeenCalled();
    expect(clock.pending.size).toBe(0);
  });

  test('waits with a still question mark under reduced motion', () => {
    stubReducedMotion(true);
    const { container } = render(<DieStage {...props({ waiting: true })} />);
    expect(container.querySelector('.flat-die-value')?.textContent).toBe('?');
  });

  test('shows the idle message under reduced motion too', () => {
    stubReducedMotion(true);
    render(<DieStage {...props()} />);
    expect(screen.getByText('La mesa espera tu tirada.')).toBeTruthy();
  });

  test('tells the number of the first die kept', () => {
    stubReducedMotion(true);
    const roll = rollMessage({
      dice: [
        { term: 0, sides: 20, value: 2, discarded: true },
        { term: 0, sides: 20, value: 11, discarded: false },
      ],
      total: 11,
    });
    const { container } = render(<DieStage {...props({ roll })} />);
    expect(container.querySelector('.flat-die-value')?.textContent).toBe('11');
  });
});

describe('the default frame loop', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('uses requestAnimationFrame and cancels it on leaving', async () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let next = 1;
    const request = vi.fn((callback: FrameRequestCallback) => {
      callbacks.set(next, callback);
      return next++;
    });
    const cancel = vi.fn((id: number) => void callbacks.delete(id));
    vi.stubGlobal('requestAnimationFrame', request);
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const { renderer, drawn } = fakeRenderer();
    const loadRenderer: LoadRenderer = async () => renderer;
    const view = render(<DieStage {...props({ loadRenderer, waiting: true })} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(request).toHaveBeenCalledTimes(1);
    act(() => callbacks.get(1)?.(500));
    expect(drawn).toHaveLength(1);
    act(() => view.unmount());
    expect(cancel).toHaveBeenCalledWith(2);
  });
});

describe('a first roll that fails before the renderer arrives', () => {
  test('does not leave the next rolls without a renderer', async () => {
    const { renderer, clock, drawn } = setup();
    let arrive: (value: DieRenderer) => void = () => {};
    const loadRenderer = vi.fn<LoadRenderer>(() => new Promise((resolve) => (arrive = resolve)));
    const onSettled = vi.fn();
    const view = render(
      <DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true, onSettled })} />,
    );
    await waitFor(() => expect(loadRenderer).toHaveBeenCalledTimes(1));
    view.rerender(<DieStage {...props({ loadRenderer, loop: clock.loop, onSettled })} />);
    await act(async () => arrive(renderer));
    view.rerender(
      <DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true, onSettled })} />,
    );
    await waitFor(() => expect(clock.pending.size).toBe(1));
    view.rerender(
      <DieStage {...props({ loadRenderer, loop: clock.loop, roll: rollMessage(), onSettled })} />,
    );
    clock.tick(0);
    clock.tick(ROLL_DURATION_MS);
    expect(drawn.length).toBeGreaterThan(0);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(loadRenderer).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).not.toHaveBeenCalled();
  });

  test('a load that fails after the stage left does not touch it', async () => {
    const { clock } = setup();
    let fail: (reason: Error) => void = () => {};
    const loadRenderer: LoadRenderer = () => new Promise((_, reject) => (fail = reject));
    const view = render(<DieStage {...props({ loadRenderer, loop: clock.loop, waiting: true })} />);
    act(() => view.unmount());
    await act(async () => fail(new Error('no webgl')));
  });
});

describe('the flat die for each roll', () => {
  test('settles again for a new roll with the same number', async () => {
    stubReducedMotion(true);
    const onSettled = vi.fn();
    const view = render(<DieStage {...props({ roll: rollMessage({ id: 'a' }), onSettled })} />);
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    view.rerender(<DieStage {...props({ roll: rollMessage({ id: 'b' }), onSettled })} />);
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(2));
  });
});
