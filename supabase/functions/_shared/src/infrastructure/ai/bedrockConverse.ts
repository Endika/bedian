// Generated from src/infrastructure/ai/bedrockConverse.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { signHeaders } from '../../server/aws/sigv4.ts';

export type BedrockConfig = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  /** The model or inference profile to call, as an id or an ARN. */
  modelId: string;
  /** The name the ledger prices the usage by, which an inference profile ARN does not say. */
  model: string;
  maxOutputTokens: number;
  timeoutMs: number;
};

export type BedrockFetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<Response>;

const parse = (text: string): unknown => {
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // Not JSON: there is no payload, and the caller refuses it as invalid.
  }
  return payload;
};

/**
 * One signed call to the Converse API: the JSON the service answered, or a short code. Nothing the
 * service said, no key and no prompt is kept in an error.
 */
export async function callConverse(
  config: BedrockConfig,
  fetchUrl: BedrockFetch,
  now: () => Date,
  request: object,
): Promise<{ ok: true; payload: unknown } | { ok: false; error: 'unavailable' | 'timeout' }> {
  const url = `https://bedrock-runtime.${config.region}.amazonaws.com/model/${encodeURIComponent(config.modelId)}/converse`;
  const body = JSON.stringify(request);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);
  try {
    const headers = await signHeaders({
      method: 'POST',
      url,
      headers: { 'content-type': 'application/json' },
      body,
      region: config.region,
      service: 'bedrock',
      at: now(),
      credentials: config,
    });
    const response = await fetchUrl(url, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, error: 'unavailable' };
    return { ok: true, payload: parse(await response.text()) };
  } catch {
    return { ok: false, error: timedOut ? 'timeout' : 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}
