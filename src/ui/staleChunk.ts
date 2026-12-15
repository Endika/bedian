import type { ComponentType } from 'preact';
import { lazy } from 'preact-iso';
import { sessionStorageOrNull } from '../application/shared/storage';

export const RELOAD_KEY = 'bedian:stale-chunk-reload';
export const RELOAD_WINDOW_MS = 30_000;

export interface StaleChunkEnv {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now: () => number;
  reload: () => void;
}

export function browserStaleChunkEnv(win: Window): StaleChunkEnv {
  return {
    storage: sessionStorageOrNull(),
    now: () => Date.now(),
    reload: () => win.location.reload(),
  };
}

/**
 * A deploy replaces the hashed chunks, so a page opened before it gets a 404 when it loads one.
 * Reloading fetches the new `index.html`; the guard keeps a chunk that is truly missing from looping.
 */
export function createStaleChunkReload(env: StaleChunkEnv) {
  let reloaded = false;

  function recentlyReloaded(): boolean {
    try {
      return env.now() - Number(env.storage?.getItem(RELOAD_KEY)) < RELOAD_WINDOW_MS;
    } catch {
      return false;
    }
  }

  function remember(): void {
    try {
      env.storage?.setItem(RELOAD_KEY, String(env.now()));
    } catch {
      // The page-life flag still stops a second reload.
    }
  }

  /** Returns whether it reloaded. */
  function handle(): boolean {
    if (reloaded || recentlyReloaded()) return false;
    reloaded = true;
    remember();
    env.reload();
    return true;
  }

  function guard<T>(load: () => Promise<T>): () => Promise<T> {
    return () =>
      load().catch((error: unknown) => {
        handle();
        throw error;
      });
  }

  function listen(win: Window): void {
    win.addEventListener('vite:preloadError', (event) => {
      if (handle()) event.preventDefault();
    });
  }

  function lazyPage<P>(load: () => Promise<ComponentType<P>>) {
    return lazy(guard(load));
  }

  return { handle, guard, listen, lazyPage };
}

export const staleChunkReload = createStaleChunkReload(browserStaleChunkEnv(window));
