// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { browserStorage, sessionStorageOrNull } from '../../../src/application/shared/storage';

describe('browserStorage', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');

  afterEach(() => {
    if (original) Object.defineProperty(window, 'localStorage', original);
  });

  test('returns window.localStorage', () => {
    expect(browserStorage()).toBe(window.localStorage);
  });

  test('returns null when access is denied', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('SecurityError');
      },
    });
    expect(browserStorage()).toBeNull();
  });
});

describe('sessionStorageOrNull', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage');

  afterEach(() => {
    if (original) Object.defineProperty(window, 'sessionStorage', original);
  });

  test('returns window.sessionStorage', () => {
    expect(sessionStorageOrNull()).toBe(window.sessionStorage);
  });

  test('returns null when access is denied', () => {
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get: () => {
        throw new Error('SecurityError');
      },
    });
    expect(sessionStorageOrNull()).toBeNull();
  });
});
