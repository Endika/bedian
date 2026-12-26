import type { TextModel } from '../../application/ai/TextModel';

export function createUnavailableTextModel(log: (code: string) => void, reason: string): TextModel {
  return {
    async complete() {
      log(reason);
      return { ok: false, error: 'unavailable' };
    },
  };
}
