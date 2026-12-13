import type { AiErrorCode, ContextBlock, TokenUsage } from '../../application/ai/GameMasterAI';
import type { RawToolCall } from '../../application/ai/gmTools';

/** The model's answer as the game master understood it, or why there was none. */
export type BridgeCallResult =
  | { ok: true; narration: unknown; toolCalls: RawToolCall[] }
  | { ok: false; error: AiErrorCode };

/** What the same tokens would cost on Bedrock, in micro-USD; null when there are no tokens to price. */
export type BridgeCallEstimate = { sonnet: number | null; haiku: number | null };

/** One model call the bridge made, kept in memory for the development panel. */
export type BridgeCall = {
  /** Grows with each call, so the panel has a stable key. */
  id: number;
  /** ISO 8601 instant the call started. */
  at: string;
  model: string;
  durationMs: number;
  request: { context: ContextBlock[]; tools: string[] };
  result: BridgeCallResult;
  /** Null when the call failed before the model counted anything. */
  usage: TokenUsage | null;
  /** What the model or its transport wrote, before any parsing; null if nothing came back. */
  raw: string | null;
  estimate: BridgeCallEstimate;
};
