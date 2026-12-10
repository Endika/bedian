import { afterEach, describe, expect, test } from 'vitest';
import {
  applyThemeChoice,
  browserStorage,
  nextThemeChoice,
  readThemeChoice,
  saveThemeChoice,
  THEME_STORAGE_KEY,
  type ThemeChoice,
} from '../../../src/application/theme/theme';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

const throwingStorage = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: (): void => {
    throw new Error('blocked');
  },
};

describe('readThemeChoice', () => {
  test('uses the bedian.theme key', () => {
    expect(THEME_STORAGE_KEY).toBe('bedian.theme');
  });

  test.each(['system', 'light', 'dark'] as const)('reads a stored choice: %s', (choice) => {
    expect(readThemeChoice(fakeStorage({ 'bedian.theme': choice }))).toBe(choice);
  });

  test('ignores other keys', () => {
    expect(readThemeChoice(fakeStorage({ theme: 'dark' }))).toBe('system');
  });

  test.each(['violeta', '', 'Dark', 'null'])(
    'falls back to system on unknown value %j',
    (value) => {
      expect(readThemeChoice(fakeStorage({ 'bedian.theme': value }))).toBe('system');
    },
  );

  test('falls back to system when nothing is stored', () => {
    expect(readThemeChoice(fakeStorage())).toBe('system');
  });

  test('falls back to system without storage', () => {
    expect(readThemeChoice(null)).toBe('system');
  });

  test('falls back to system when storage throws', () => {
    expect(readThemeChoice(throwingStorage)).toBe('system');
  });
});

describe('saveThemeChoice', () => {
  test.each(['system', 'light', 'dark'] as const)('stores %s under bedian.theme', (choice) => {
    const storage = fakeStorage();
    saveThemeChoice(storage, choice);
    expect([...storage.data]).toEqual([['bedian.theme', choice]]);
  });

  test('does not throw when storage throws', () => {
    expect(() => saveThemeChoice(throwingStorage, 'dark')).not.toThrow();
  });

  test('does not throw without storage', () => {
    expect(() => saveThemeChoice(null, 'dark')).not.toThrow();
  });
});

describe('nextThemeChoice', () => {
  test('cycles choices', () => {
    expect(nextThemeChoice('system')).toBe('light');
    expect(nextThemeChoice('light')).toBe('dark');
    expect(nextThemeChoice('dark')).toBe('system');
  });
});

describe('applyThemeChoice', () => {
  test('applies and clears data-theme', () => {
    const el = document.createElement('div');
    applyThemeChoice(el, 'dark');
    expect(el.dataset.theme).toBe('dark');
    applyThemeChoice(el, 'light');
    expect(el.dataset.theme).toBe('light');
    applyThemeChoice(el, 'system');
    expect(el.hasAttribute('data-theme')).toBe(false);
  });

  test('clearing is a no-op when no theme is set', () => {
    const el = document.createElement('div');
    applyThemeChoice(el, 'system' satisfies ThemeChoice);
    expect(el.hasAttribute('data-theme')).toBe(false);
  });
});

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
