import { describe, expect, test } from 'vitest';
import {
  autoCompanionsKey,
  readAutoCompanions,
  rememberAutoCompanions,
} from '../../../../src/application/campaign/companionTable/autoCompanions';

const memory = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
};

const REFUSING = {
  getItem: () => {
    throw new Error('no');
  },
  setItem: () => {
    throw new Error('no');
  },
};

describe('the companions playing on their own', () => {
  test('is on until it is turned off, per table', () => {
    const storage = memory();
    expect(readAutoCompanions(storage, 'c1')).toBe(true);
    rememberAutoCompanions(storage, 'c1', false);
    expect(readAutoCompanions(storage, 'c1')).toBe(false);
    expect(readAutoCompanions(storage, 'c2')).toBe(true);
    rememberAutoCompanions(storage, 'c1', true);
    expect(readAutoCompanions(storage, 'c1')).toBe(true);
    expect(storage.data.get(autoCompanionsKey('c1'))).toBe('on');
  });

  test('stays on without a storage, or when the browser refuses', () => {
    expect(readAutoCompanions(null, 'c1')).toBe(true);
    expect(readAutoCompanions(REFUSING, 'c1')).toBe(true);
    expect(() => rememberAutoCompanions(null, 'c1', false)).not.toThrow();
    expect(() => rememberAutoCompanions(REFUSING, 'c1', false)).not.toThrow();
  });
});
