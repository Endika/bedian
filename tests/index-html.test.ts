import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';
import { THEME_STORAGE_KEY } from '../src/application/theme/theme';

const html = readFileSync('index.html', 'utf8');
const script =
  new DOMParser().parseFromString(html, 'text/html').querySelector('script:not([src])')
    ?.textContent ?? '';

function runWith(localStorage: () => unknown) {
  const dataset: Record<string, string> = {};
  const context = {
    document: { documentElement: { dataset } },
    get localStorage() {
      return localStorage();
    },
  };
  vm.runInNewContext(script, context);
  return dataset;
}

const storing = (value: string) => ({
  getItem: (key: string) => (key === THEME_STORAGE_KEY ? value : null),
});

test('the inline script exists', () => {
  expect(script).not.toBe('');
});

test('the inline script reads the key the app writes', () => {
  expect(/getItem\('([^']+)'\)/.exec(script)?.[1]).toBe(THEME_STORAGE_KEY);
});

test.each(['dark', 'light'])('sets data-theme from a stored %s', (value) => {
  expect(runWith(() => storing(value))).toEqual({ theme: value });
});

test.each(['violeta', 'system', ''])('leaves data-theme unset for %j', (value) => {
  expect(runWith(() => storing(value))).toEqual({});
});

test('leaves data-theme unset when nothing is stored', () => {
  expect(runWith(() => storing('')).theme).toBeUndefined();
});

test('does not throw and leaves data-theme unset when storage access throws', () => {
  const throwing = () => {
    throw new Error('SecurityError');
  };
  expect(runWith(throwing)).toEqual({});
});

test('does not throw when getItem throws', () => {
  const dataset = runWith(() => ({
    getItem: () => {
      throw new Error('blocked');
    },
  }));
  expect(dataset).toEqual({});
});
