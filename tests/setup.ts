import { configure } from '@testing-library/preact';
import { options } from 'preact';
import { afterEach, vi } from 'vitest';

const pendingLoads = new Set<Promise<unknown>>();

// A page that a test navigates to starts a dynamic import the test never awaits. Left running when the file ends, it
// fails with EnvironmentTeardownError once jsdom is gone, so every test waits for its page loads before it finishes.
vi.mock('preact-iso', async (importOriginal) => {
  const original = await importOriginal<typeof import('preact-iso')>();
  return {
    ...original,
    lazy: ((load: () => Promise<unknown>) =>
      original.lazy(() => {
        const loading = load();
        pendingLoads.add(loading);
        return loading;
      })) as typeof original.lazy,
  };
});

afterEach(async () => {
  await Promise.allSettled([...pendingLoads]);
  pendingLoads.clear();
});

// Preact's hooks cancel their frame callback with cancelAnimationFrame, which no longer exists once jsdom is torn down.
options.requestAnimationFrame = (callback) => setTimeout(callback, 0);

// The pages load lazily, and a loaded machine can take longer than the default second.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not lay anything out, so it has nothing to scroll.
Element.prototype.scrollIntoView = () => {};
