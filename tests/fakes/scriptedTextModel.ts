import type { AiErrorCode } from '../../src/application/ai/GameMasterAI';
import type { BudgetScope, TextModel, TextRequest } from '../../src/application/ai/TextModel';

export type TextStep = string | { error: AiErrorCode; scope?: BudgetScope };

export type ScriptedTextModel = TextModel & {
  /** Every request received so far, in order. */
  readonly requests: readonly TextRequest[];
};

export const SCRIPTED_USAGE = {
  inputTokens: 10,
  outputTokens: 20,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: 'scripted',
};

/** A model that answers from a script, one step per call; past its end it is `unavailable`. */
export function createScriptedTextModel(script: readonly TextStep[]): ScriptedTextModel {
  const requests: TextRequest[] = [];
  return {
    requests,
    async complete(request) {
      const step = script[requests.length];
      requests.push(request);
      if (step === undefined) return { ok: false, error: 'unavailable' };
      if (typeof step === 'string') return { ok: true, text: step, usage: SCRIPTED_USAGE };
      return step.scope === undefined
        ? { ok: false, error: step.error }
        : { ok: false, error: step.error, scope: step.scope };
    },
  };
}
