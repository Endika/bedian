import { expect, test } from 'vitest';
import { createPosthogTelemetry } from '../../../src/infrastructure/telemetry/posthogTelemetry';

function setup(
  send: (url: string, init: RequestInit) => Promise<Response>,
  key: string | undefined = 'phc_test',
) {
  const sending: Promise<unknown>[] = [];
  const telemetry = createPosthogTelemetry({
    key,
    source: 'board',
    send: send as typeof fetch,
    waitUntil: (sent) => sending.push(sent),
  });
  return { telemetry, sending };
}

test('an event goes to the European Union as one of the app, with nobody behind it', async () => {
  const sent: [string, RequestInit][] = [];
  const { telemetry, sending } = setup(async (...request) => {
    sent.push(request);
    return new Response();
  });
  telemetry.report({ kind: 'ai_failure', task: 'gm', code: 'timeout' });
  await Promise.all(sending);

  expect(sending).toHaveLength(1);
  expect(sent).toHaveLength(1);
  const [[url, init]] = sent as [[string, RequestInit]];
  expect(url).toBe('https://eu.i.posthog.com/i/v0/e/');
  expect(init).toMatchObject({
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
  });
  expect(JSON.parse(init.body as string)).toStrictEqual({
    api_key: 'phc_test',
    event: 'bedian_ai_failure',
    distinct_id: 'bedian-board',
    properties: {
      task: 'gm',
      code: 'timeout',
      app: 'bedian',
      source: 'board',
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: '0.0.0.0',
    },
  });
});

test('without a key nothing is sent', () => {
  const { telemetry, sending } = setup(async () => new Response(), '');
  telemetry.report({ kind: 'notice', code: 'summary_threw' });
  expect(sending).toStrictEqual([]);
});

test('an event that cannot be sent breaks nothing', async () => {
  const { telemetry, sending } = setup(async () => {
    throw new Error('offline');
  });
  telemetry.report({ kind: 'notice', code: 'summary_threw' });
  await expect(Promise.all(sending)).resolves.toStrictEqual([undefined]);
});
