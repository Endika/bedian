export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type PrefixedStorage = Pick<Storage, 'getItem' | 'removeItem' | 'key' | 'length'>;

/** Runs an action on the storage of the browser: with none, or one that refuses, the fallback is the answer. */
export function guarded(storage: DraftStorage | null) {
  return <T>(action: (target: DraftStorage) => T, fallback: T): T => {
    // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch gives the same fallback
    if (storage === null) return fallback;
    try {
      return action(storage);
    } catch {
      return fallback;
    }
  };
}

/** Removes every key that starts with one of the prefixes; a storage that refuses has nothing that can be cleared from here. */
export function removeWithPrefixes(
  storage: PrefixedStorage | null,
  prefixes: readonly string[],
): void {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch swallows it
  if (storage === null) return;
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (key !== null && prefixes.some((prefix) => key.startsWith(prefix))) {
        storage.removeItem(key);
      }
    }
  } catch {
    // Nothing more can be done from here.
  }
}
