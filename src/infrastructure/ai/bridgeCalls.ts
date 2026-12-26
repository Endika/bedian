import type { AiErrorCode, ContextBlock, TokenUsage } from '../../application/ai/GameMasterAI';
import type { RawToolCall } from '../../application/ai/toolSpec';
import { BRIDGE_CALLS_PATH, BRIDGE_TOKEN_HEADER, BRIDGE_TOKEN_PATH } from './bridgeProtocol';

export type BridgeCallResult =
  { ok: true; narration: unknown; toolCalls: RawToolCall[] } | { ok: false; error: AiErrorCode };

/** In micro-USD; null when there are no tokens to price. */
export type BridgeCallEstimate = { sonnet: number | null; haiku: number | null };

/** Kept in memory. */
export type BridgeCall = {
  id: number;
  /** ISO 8601, start of the call. */
  at: string;
  model: string;
  durationMs: number;
  request: { context: ContextBlock[]; tools: string[] };
  result: BridgeCallResult;
  /** Null when the call failed before the model counted anything. */
  usage: TokenUsage | null;
  /** Unparsed; null if nothing came back. */
  raw: string | null;
  estimate: BridgeCallEstimate;
};

export type BridgeCallsClient = {
  /** Newest first. */
  list(): Promise<BridgeCall[]>;
  clear(): Promise<void>;
};

export type BridgeCallsDeps = {
  url: string;
  fetch(input: string, init?: RequestInit): Promise<Response>;
};

/** Read with the token the dev server serves. Dev only. */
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
