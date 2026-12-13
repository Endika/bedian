import type { GameMasterAI, GameMasterResult } from '../../application/ai/GameMasterAI';
import { costOf, PRICES } from '../../domain/ai/CostLedger';
import type {
  BridgeCall,
  BridgeCallEstimate,
  BridgeCallResult,
} from '../../infrastructure/ai/bridgeCalls';
import type { RawCapture } from './rawCapture';

/** How many calls the panel can look back on. */
export const MAX_RECORDED_CALLS = 200;

export const SONNET_MODEL = 'eu.anthropic.claude-sonnet-4-6';
export const HAIKU_MODEL = 'eu.anthropic.claude-haiku-4-5-20251001-v1:0';

type Usage = NonNullable<BridgeCall['usage']>;

function estimate(usage: Usage | null): BridgeCallEstimate {
  if (usage === null) return { sonnet: null, haiku: null };
  const priced = (model: string) => {
    const cost = costOf(usage, model, PRICES);
    return cost.ok ? cost.microusd : null;
  };
  return { sonnet: priced(SONNET_MODEL), haiku: priced(HAIKU_MODEL) };
}

function resultOf(answer: GameMasterResult): BridgeCallResult {
  return answer.ok
    ? { ok: true, narration: answer.turn.narration, toolCalls: answer.turn.toolCalls }
    : { ok: false, error: answer.error };
}

/** The last calls of the model, in memory only: nothing is written to disk. */
export function createCallRecorder(deps: { capture: RawCapture; now(): number; model: string }) {
  let calls: BridgeCall[] = [];
  let nextId = 1;
  return {
    /** The same game master, noting every call it makes. */
    record(inner: GameMasterAI): GameMasterAI {
      return {
        async takeTurn(request) {
          const started = deps.now();
          const { value: answer, raw } = await deps.capture.scope(() => inner.takeTurn(request));
          const usage = answer.ok ? answer.turn.usage : null;
          calls = [
            ...calls,
            {
              id: nextId++,
              at: new Date(started).toISOString(),
              model: usage?.model ?? deps.model,
              durationMs: deps.now() - started,
              request: {
                context: request.context.map((block) => ({ ...block })),
                tools: request.tools.map((tool) => tool.name),
              },
              result: resultOf(answer),
              usage,
              raw,
              estimate: estimate(usage),
            },
          ].slice(-MAX_RECORDED_CALLS);
          return answer;
        },
      };
    },
    /** Newest first. */
    list: (): BridgeCall[] => [...calls].reverse(),
    clear(): void {
      calls = [];
    },
  };
}

export type CallRecorder = ReturnType<typeof createCallRecorder>;
