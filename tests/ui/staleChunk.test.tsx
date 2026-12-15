import { describe, expect, test, vi } from 'vitest';
import {
  browserStaleChunkEnv,
  createStaleChunkReload,
  RELOAD_KEY,
  RELOAD_WINDOW_MS,
  type StaleChunkEnv,
} from '../../src/ui/staleChunk';

function setup(overrides: Partial<StaleChunkEnv> = {}) {
  const values = new Map<string, string>();
  const clock = { now: 1_000_000 };
  const reload = vi.fn();
  const env: StaleChunkEnv = {
    storage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
    },
    now: () => clock.now,
    reload,
    ...overrides,
  };
  return { reloader: createStaleChunkReload(env), values, clock, reload };
}

describe('handle', () => {
  test('reloads on the first failure and remembers when', () => {
    const { reloader, values, reload } = setup();
    expect(reloader.handle()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(values.get(RELOAD_KEY)).toBe('1000000');
  });

  test('does not reload twice in one page life', () => {
    const { reloader, clock, reload } = setup();
    reloader.handle();
    clock.now += RELOAD_WINDOW_MS * 10;
    expect(reloader.handle()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('does not reload again right after a reload that failed too', () => {
    const { reloader, values, clock, reload } = setup();
    values.set(RELOAD_KEY, String(clock.now - RELOAD_WINDOW_MS + 1));
    expect(reloader.handle()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(values.get(RELOAD_KEY)).toBe(String(clock.now - RELOAD_WINDOW_MS + 1));
  });

  test('reloads again once the window has passed', () => {
    const { reloader, values, clock, reload } = setup();
    values.set(RELOAD_KEY, String(clock.now - RELOAD_WINDOW_MS));
    expect(reloader.handle()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('ignores a stored value that is not a time', () => {
    const { reloader, values, reload } = setup();
    values.set(RELOAD_KEY, 'garbage');
    expect(reloader.handle()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('reloads once per page life without storage', () => {
    const { reloader, reload } = setup({ storage: null });
    expect(reloader.handle()).toBe(true);
    expect(reloader.handle()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('reloads once per page life when storage throws', () => {
    const broken = () => {
      throw new Error('denied');
    };
    const { reloader, reload } = setup({ storage: { getItem: broken, setItem: broken } });
    expect(reloader.handle()).toBe(true);
    expect(reloader.handle()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('listen', () => {
  test('reloads on a preload error and cancels it, but lets a repeated one through', () => {
    const { reloader, reload } = setup();
    reloader.listen(window);
    const first = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(first);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(first.defaultPrevented).toBe(true);
    const second = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(second);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
  });
});

describe('guard', () => {
  test('passes a loaded module through untouched', async () => {
    const { reloader, reload } = setup();
    await expect(reloader.guard(() => Promise.resolve('page'))()).resolves.toBe('page');
    expect(reload).not.toHaveBeenCalled();
  });

  test('reloads and rethrows when the import is rejected', async () => {
    const { reloader, reload } = setup();
    const failure = new Error('Failed to fetch dynamically imported module');
    await expect(reloader.guard(() => Promise.reject(failure))()).rejects.toBe(failure);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('browserStaleChunkEnv', () => {
  test('reloads through the window location, reads the clock and uses session storage', () => {
    const reload = vi.fn();
    const env = browserStaleChunkEnv({ location: { reload } } as unknown as Window);
    env.reload();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(env.now()).toBeCloseTo(Date.now(), -3);
    expect(env.storage).toBe(window.sessionStorage);
  });
});
