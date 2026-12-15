import type { TextModel } from '../../application/ai/TextModel';

/** A text model that is not there: every call is `unavailable`, and the reason is logged each time. */
export function createUnavailableTextModel(log: (code: string) => void, reason: string): TextModel {
  return {
    async complete() {
      log(reason);
      return { ok: false, error: 'unavailable' };
    },
  };
}
