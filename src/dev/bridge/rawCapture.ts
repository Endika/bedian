import { AsyncLocalStorage } from 'node:async_hooks';
import type { ClaudeRun } from '../../infrastructure/ai/claudeCodeGameMaster';
import type { OllamaFetch } from '../../infrastructure/ai/ollamaChat';

type Slot = { raw: string | null };

/** Each call has its own slot, so concurrent turns never mix their texts. */
export function createRawCapture() {
  const slots = new AsyncLocalStorage<Slot>();
  const keep = (raw: string) => {
    const slot = slots.getStore();
    if (slot !== undefined) slot.raw = raw;
  };
  return {
    async scope<T>(work: () => Promise<T>): Promise<{ value: T; raw: string | null }> {
      const slot: Slot = { raw: null };
      const value = await slots.run(slot, work);
      return { value, raw: slot.raw };
    },
    run(inner: ClaudeRun): ClaudeRun {
      return async (args, stdin) => {
        const outcome = await inner(args, stdin);
        keep(outcome.stdout);
        return outcome;
      };
    },
    fetch(inner: OllamaFetch): OllamaFetch {
      return async (url, init) => {
        const response = await inner(url, init);
        const text = await response.text();
        keep(text);
        return new Response(text, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        });
      };
    },
  };
}

export type RawCapture = ReturnType<typeof createRawCapture>;
