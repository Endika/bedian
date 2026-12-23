import { expect, test } from 'vitest';
import {
  asksNotToBeTracked,
  watchCrashes,
} from '../../../src/infrastructure/telemetry/watchCrashes';

const origin = 'https://app.example';
const thrownAt = (line: number) =>
  Object.assign(new Error('secret'), { stack: `at ${origin}/bedian/a.js:${line}:1` });

test('each error that nothing caught is told once, with the version', () => {
  const sent: unknown[] = [];
  const target = Object.assign(new EventTarget(), { location: { origin, pathname: '/bedian/' } });
  watchCrashes(
    target as unknown as Window,
    async (...event) => {
      sent.push(event);
    },
    '1.2.3',
  );
  const fail = (error: unknown) =>
    target.dispatchEvent(Object.assign(new Event('error'), { error }));
  fail(thrownAt(1));
  fail(thrownAt(1));
  fail('not an error');
  target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: thrownAt(2) }));

  const crash = (frame: string) => [
    'web_crash',
    { name: 'Error', frames: [frame], page: '/bedian/', version: '1.2.3' },
  ];
  expect(sent).toStrictEqual([crash('a.js:1:1'), crash('a.js:2:1')]);
});

test('a browser asks not to be tracked in either of two ways', () => {
  expect(asksNotToBeTracked({ globalPrivacyControl: true })).toBe(true);
  expect(asksNotToBeTracked({ doNotTrack: '1' })).toBe(true);
  expect(asksNotToBeTracked({ globalPrivacyControl: false, doNotTrack: null })).toBe(false);
});
