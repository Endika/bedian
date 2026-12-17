import { vi } from 'vitest';

export class FakeObserver {
  disconnected = false;
  readonly callback: IntersectionObserverCallback;
  readonly options: IntersectionObserverInit | undefined;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
  }
  observe() {}
  unobserve() {}
  takeRecords() {
    return [];
  }
  disconnect() {
    this.disconnected = true;
  }
  report(...flags: boolean[]) {
    this.callback(
      flags.map((isIntersecting) => ({ isIntersecting }) as IntersectionObserverEntry),
      this as never,
    );
  }
}

/** Installs an IntersectionObserver that never fires by itself; the test reports what is on screen. */
export function watchObservers(): FakeObserver[] {
  const created: FakeObserver[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class extends FakeObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super(callback, options);
        created.push(this);
      }
    },
  );
  return created;
}
