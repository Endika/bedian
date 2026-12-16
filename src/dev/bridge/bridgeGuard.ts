import { createHash, timingSafeEqual } from 'node:crypto';
import { DEV_WEB_ORIGIN } from '../../application/ai/bridgeProtocol';
import { BRIDGE_TOKEN_HEADER } from '../../infrastructure/ai/bridgeProtocol';

/** The origins of the Vite dev server: the only pages that may talk to the bridge. */
export const DEV_ORIGINS: readonly string[] = [DEV_WEB_ORIGIN, 'http://127.0.0.1:5173'];

const sha256 = (text: string) => createHash('sha256').update(text).digest();

/** Compares two secrets in constant time, whatever their lengths. */
export const sameSecret = (given: string, expected: string): boolean =>
  timingSafeEqual(sha256(given), sha256(expected));

const refuse = (status: number, error: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });

/**
 * Puts the bridge's own rules in front of the game master handler: only the dev server's origins,
 * and only with the token of this run, in addition to the person's JWT the handler checks itself.
 */
export function createBridgeGuard(options: {
  token: string;
  origins: readonly string[];
  handle(request: Request): Promise<Response>;
}): (request: Request) => Promise<Response> {
  return async (request) => {
    const origin = request.headers.get('Origin');
    if (origin !== null && !options.origins.includes(origin))
      return refuse(403, 'forbidden_origin');
    const cors: Record<string, string> =
      origin === null
        ? {}
        : {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Headers': `authorization, apikey, content-type, x-client-info, ${BRIDGE_TOKEN_HEADER.toLowerCase()}`,
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            Vary: 'Origin',
          };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const given = request.headers.get(BRIDGE_TOKEN_HEADER);
    if (given === null || !sameSecret(given, options.token)) {
      return refuse(401, 'unauthorized', cors);
    }
    const response = await options.handle(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(cors)) headers.set(name, value);
    return new Response(response.body, { status: response.status, headers });
  };
}
