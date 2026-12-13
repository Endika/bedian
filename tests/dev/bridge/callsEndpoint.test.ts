import { describe, expect, test } from 'vitest';
import type { CallRecorder } from '../../../src/dev/bridge/callRecorder';
import { withCallsEndpoint } from '../../../src/dev/bridge/callsEndpoint';
import type { BridgeCall } from '../../../src/infrastructure/ai/bridgeCalls';

const call = { id: 3 } as BridgeCall;

function setup() {
  const events: string[] = [];
  const recorder = {
    list: () => [call],
    clear: () => events.push('clear'),
  } as unknown as CallRecorder;
  const served = withCallsEndpoint(recorder, async (request) => {
    events.push(`handled ${request.method} ${new URL(request.url).pathname}`);
    return new Response('inner', { status: 202 });
  });
  const send = (method: string, path: string) =>
    served(new Request(`http://127.0.0.1:8787${path}`, { method }));
  return { events, send };
}

describe('the calls endpoint', () => {
  test('lists the calls as JSON that is never cached', async () => {
    const { send, events } = setup();
    const response = await send('GET', '/calls');
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual([call]);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(events).toStrictEqual([]);
  });

  test('clears them on DELETE and answers no content', async () => {
    const { send, events } = setup();
    const response = await send('DELETE', '/calls');
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(events).toStrictEqual(['clear']);
  });

  test.each(['POST', 'PUT', 'PATCH'])('refuses %s, and clears nothing', async (method) => {
    const { send, events } = setup();
    const response = await send(method, '/calls');
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, DELETE');
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toStrictEqual({ error: 'method_not_allowed' });
    expect(events).toStrictEqual([]);
  });

  test('ignores a query string, and leaves every other path to the handler', async () => {
    const { send, events } = setup();
    expect((await send('GET', '/calls?x=1')).status).toBe(200);
    for (const path of ['/', '/calls/', '/calls/1', '/call']) {
      const response = await send('POST', path);
      expect(response.status).toBe(202);
      expect(events.at(-1)).toBe(`handled POST ${path}`);
    }
  });
});
