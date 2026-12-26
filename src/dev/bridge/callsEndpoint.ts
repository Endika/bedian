import { BRIDGE_CALLS_PATH } from '../../infrastructure/ai/bridgeProtocol';
import type { CallRecorder } from './callRecorder';

const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

/** Sits behind the guard, so token and origin are already checked. */
export function withCallsEndpoint(
  recorder: CallRecorder,
  handle: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (new URL(request.url).pathname !== BRIDGE_CALLS_PATH) return handle(request);
    if (request.method === 'GET') {
      return new Response(JSON.stringify(recorder.list()), { status: 200, headers: JSON_HEADERS });
    }
    if (request.method === 'DELETE') {
      recorder.clear();
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { ...JSON_HEADERS, Allow: 'GET, DELETE' },
    });
  };
}
