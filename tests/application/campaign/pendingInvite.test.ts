import { describe, expect, test } from 'vitest';
import {
  createPendingInvite,
  PENDING_INVITE_KEY,
} from '../../../src/application/campaign/pendingInvite';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

const broken: Storage = {
  length: 0,
  clear() {
    throw new Error('denied');
  },
  getItem() {
    throw new Error('denied');
  },
  key() {
    throw new Error('denied');
  },
  removeItem() {
    throw new Error('denied');
  },
  setItem() {
    throw new Error('denied');
  },
};

describe('the pending invitation', () => {
  test('has a key of its own in the storage', () => {
    expect(PENDING_INVITE_KEY).toBe('bedian:pending-invite');
  });

  test('is kept in the storage under its key and read back', () => {
    const storage = memoryStorage();
    const pending = createPendingInvite(storage);
    expect(pending.load()).toBeNull();
    pending.save('tok');
    expect(storage.getItem(PENDING_INVITE_KEY)).toBe('tok');
    expect(pending.load()).toBe('tok');
  });

  test('is cleared from the storage and from memory', () => {
    const storage = memoryStorage();
    const pending = createPendingInvite(storage);
    pending.save('tok');
    pending.clear();
    expect(storage.getItem(PENDING_INVITE_KEY)).toBeNull();
    expect(pending.load()).toBeNull();
    const again = createPendingInvite(storage);
    expect(again.load()).toBeNull();
  });

  test('the storage wins over memory, which only fills in when there is none', () => {
    const storage = memoryStorage();
    const pending = createPendingInvite(storage);
    pending.save('first');
    storage.setItem(PENDING_INVITE_KEY, 'second');
    expect(pending.load()).toBe('second');
    storage.removeItem(PENDING_INVITE_KEY);
    expect(pending.load()).toBe('first');
  });

  test('without storage it lives in memory', () => {
    const pending = createPendingInvite(null);
    expect(pending.load()).toBeNull();
    pending.save('tok');
    expect(pending.load()).toBe('tok');
    pending.clear();
    expect(pending.load()).toBeNull();
  });

  test('a storage that refuses does not break it', () => {
    const pending = createPendingInvite(broken);
    pending.save('tok');
    expect(pending.load()).toBe('tok');
    pending.clear();
    expect(pending.load()).toBeNull();
  });
});
