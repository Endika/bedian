import { afterEach, expect, test, vi } from 'vitest';
import { reportCrashes } from '../../src/bootstrap/crashes';

afterEach(() => vi.unstubAllGlobals());

const origin = 'https://app.example';

function crashing(key: string | undefined, navigator: object = {}) {
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    sent.push(init.body as string);
  });
  const target = Object.assign(new EventTarget(), {
    location: { origin, pathname: '/bedian/' },
    navigator,
  });
  reportCrashes(target as unknown as Window, key, '1.2.3');
  const error = Object.assign(new Error('x'), { stack: `at ${origin}/bedian/a.js:1:1` });
  target.dispatchEvent(Object.assign(new Event('error'), { error }));
  return sent.map((body) => JSON.parse(body));
}

test('an error of the web is sent as one of the web', () => {
  expect(crashing('phc_test')).toMatchObject([
    { api_key: 'phc_test', event: 'bedian_web_crash', properties: { source: 'web' } },
  ]);
});

test('nothing is sent without a key, nor for whoever asks not to be tracked', () => {
  expect(crashing(undefined)).toStrictEqual([]);
  expect(crashing('phc_test', { globalPrivacyControl: true })).toStrictEqual([]);
});
