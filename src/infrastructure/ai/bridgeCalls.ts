import type { AiErrorCode, ContextBlock, TokenUsage } from '../../application/ai/GameMasterAI';
import type { RawToolCall } from '../../application/ai/gmTools';
import { BRIDGE_CALLS_PATH, BRIDGE_TOKEN_HEADER, BRIDGE_TOKEN_PATH } from './bridgeProtocol';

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

export type BridgeCallsClient = {
  /** Newest first. */
  list(): Promise<BridgeCall[]>;
  clear(): Promise<void>;
};

export type BridgeCallsDeps = {
  /** The bridge's address. */
  url: string;
  fetch(input: string, init?: RequestInit): Promise<Response>;
};

/** The bridge's record of the model calls, read with the token the dev server serves. Dev only. */
export function createBridgeCallsClient(deps: BridgeCallsDeps): BridgeCallsClient {
  const callsUrl = new URL(BRIDGE_CALLS_PATH, deps.url).href;
  async function send(method: 'GET' | 'DELETE'): Promise<Response> {
    const tokenResponse = await deps.fetch(BRIDGE_TOKEN_PATH);
    if (!tokenResponse.ok) throw new TypeError('the bridge token is not served');
    const response = await deps.fetch(callsUrl, {
      method,
      headers: { [BRIDGE_TOKEN_HEADER]: await tokenResponse.text() },
    });
    if (!response.ok) throw new TypeError(`the bridge answered ${response.status}`);
    return response;
  }
  return {
    async list() {
      return (await (await send('GET')).json()) as BridgeCall[];
    },
    async clear() {
      await send('DELETE');
    },
  };
}
