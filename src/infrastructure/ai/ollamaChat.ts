export type OllamaConfig = {
  model: string;
  /** Where Ollama listens, for instance `http://127.0.0.1:11434`. */
  url: string;
  maxOutputTokens: number;
  /** The context window to ask for: Ollama's default is too small for the rules and the scene. */
  contextTokens: number;
  timeoutMs: number;
};

export type OllamaFetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<Response>;

/**
 * One chat call to Ollama, answered in the JSON the `format` asks for ('json' for any object, or a
 * schema): the text of the response, or a short code. Nothing the service said is kept in an error.
 */
export async function callOllama(
  fetchUrl: OllamaFetch,
  config: OllamaConfig,
  format: object | 'json',
  system: string,
  user: string,
): Promise<{ ok: true; text: string } | { ok: false; error: 'unavailable' | 'timeout' }> {
  const body = JSON.stringify({
    model: config.model,
    stream: false,
    format,
    options: { num_predict: config.maxOutputTokens, num_ctx: config.contextTokens },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.timeoutMs);
  try {
    const response = await fetchUrl(new URL('/api/chat', config.url).href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, error: 'unavailable' };
    return { ok: true, text: await response.text() };
  } catch {
    return { ok: false, error: timedOut ? 'timeout' : 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}
