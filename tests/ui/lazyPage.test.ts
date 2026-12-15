import { describe, expect, test, vi } from 'vitest';
import { createStaleChunkReload } from '../../src/ui/staleChunk';

// preact-iso leaves a rejected loader as an unhandled rejection, so the loader it receives is checked directly.
vi.mock('preact-iso', () => ({ lazy: (load: () => Promise<unknown>) => load }));

function setup() {
  const reload = vi.fn();
  const reloader = createStaleChunkReload({ storage: null, now: () => 0, reload });
  return { reloader, reload };
}

describe('lazyPage', () => {
  test('hands preact-iso a loader that resolves to the page', async () => {
    const { reloader, reload } = setup();
    const Page = () => null;
    const load = reloader.lazyPage(() =>
      Promise.resolve(Page),
    ) as unknown as () => Promise<unknown>;
    await expect(load()).resolves.toBe(Page);
    expect(reload).not.toHaveBeenCalled();
  });

  test('reloads when the page import is rejected', async () => {
    const { reloader, reload } = setup();
    const failure = new Error('404');
    const load = reloader.lazyPage(() =>
      Promise.reject(failure),
    ) as unknown as () => Promise<unknown>;
    await expect(load()).rejects.toBe(failure);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
