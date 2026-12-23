import { expect, test } from 'vitest';
import { crashReport } from '../../../src/application/telemetry/crashReport';

const origin = 'https://app.example';
const at = (pathname: string) => ({ origin, pathname });
const failing = (...lines: string[]) =>
  Object.assign(new TypeError('Ana wrote this'), { stack: lines.join('\n') });

test('an error is told by its kind, its places in the code and the page, never by its message', () => {
  const error = failing(
    'TypeError: Ana wrote this',
    `    at eval (${origin}/bedian/)`,
    `    at draw (${origin}/bedian/assets/Table-x_1.js:12:34)`,
    `    at ${origin}/bedian/src/ui/App.tsx?t=17:5:6`,
    `load@${origin}/bedian/assets/index.js:7:8`,
  );
  expect(crashReport(error, at('/bedian/campanas/3f2-Ana/mesa'))).toStrictEqual({
    name: 'TypeError',
    frames: ['Table-x_1.js:12:34', 'App.tsx:5:6', 'index.js:7:8'],
    page: '/bedian/campanas/:id/mesa',
  });
});

test('only the five nearest places are told', () => {
  const lines = Array.from({ length: 7 }, (_, n) => `at ${origin}/bedian/a.js:${n + 1}:1`);
  expect(crashReport(failing(...lines), at('/'))?.frames).toStrictEqual(
    [1, 2, 3, 4, 5].map((n) => `a.js:${n}:1`),
  );
});

test('what the app did not throw is not told', () => {
  const extension = failing('at chrome-extension://abc/bedian/a.js:1:1');
  const neighbour = failing(`at ${origin}/other/a.js:1:1`);
  const nowhere = Object.assign(new Error('x'), { stack: undefined });
  for (const error of [extension, neighbour, nowhere, 'text', null]) {
    expect(crashReport(error, at('/'))).toBeNull();
  }
});
