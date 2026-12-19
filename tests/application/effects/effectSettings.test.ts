import { describe, expect, test, vi } from 'vitest';
import {
  createEffectSettings,
  DEFAULT_EFFECTS,
  EFFECTS_STORAGE_KEY,
  parseEffectSettings,
} from '../../../src/application/effects/effectSettings';

const stored = (value: unknown) => JSON.stringify(value);

function memory(initial?: string) {
  const kept = new Map<string, string>(
    initial === undefined ? [] : [[EFFECTS_STORAGE_KEY, initial]],
  );
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(key, value);
    },
  };
}

describe('reading what was kept', () => {
  test('nothing kept is the defaults: on, at 60 %, with the full effects', () => {
    expect(parseEffectSettings(null)).toStrictEqual({ volume: 0.6, muted: false, calm: false });
    expect(DEFAULT_EFFECTS).toStrictEqual({ volume: 0.6, muted: false, calm: false });
  });

  test('reads every field', () => {
    expect(parseEffectSettings(stored({ volume: 0.25, muted: true, calm: true }))).toStrictEqual({
      volume: 0.25,
      muted: true,
      calm: true,
    });
  });

  test('the ends of the volume are valid', () => {
    expect(parseEffectSettings(stored({ volume: 0 })).volume).toBe(0);
    expect(parseEffectSettings(stored({ volume: 1 })).volume).toBe(1);
  });

  test.each([-0.01, 1.01, 50, '0.5', null, true, [0.5]])(
    'a volume of %j is the default',
    (volume) => {
      expect(parseEffectSettings(stored({ volume })).volume).toBe(0.6);
    },
  );

  test.each(['yes', 1, 0, null, []])('a flag of %j is the default', (flag) => {
    const read = parseEffectSettings(stored({ muted: flag, calm: flag }));
    expect(read.muted).toBe(false);
    expect(read.calm).toBe(false);
  });

  test('what is wrong in one field does not spoil the others', () => {
    expect(parseEffectSettings(stored({ volume: 7, muted: true, calm: 'x' }))).toStrictEqual({
      volume: 0.6,
      muted: true,
      calm: false,
    });
  });

  test.each(['{', '', 'null', '7', '"text"', '[]', 'true'])('%j is the defaults', (raw) => {
    expect(parseEffectSettings(raw)).toStrictEqual(DEFAULT_EFFECTS);
  });
});

describe('the settings of the device', () => {
  test('are read once from where the device keeps them', () => {
    const storage = memory(stored({ volume: 0.4, muted: true }));
    const settings = createEffectSettings(() => storage);
    expect(settings.get()).toStrictEqual({ volume: 0.4, muted: true, calm: false });
  });

  test('are written under their own key at each change, and a change leaves the rest as it was', () => {
    const storage = memory();
    const settings = createEffectSettings(() => storage);
    settings.update({ volume: 0.9 });
    settings.update({ calm: true });
    expect(settings.get()).toStrictEqual({ volume: 0.9, muted: false, calm: true });
    expect(EFFECTS_STORAGE_KEY).toBe('bedian.effects.v1');
    expect(JSON.parse(storage.kept.get(EFFECTS_STORAGE_KEY) ?? '')).toStrictEqual({
      volume: 0.9,
      muted: false,
      calm: true,
    });
  });

  test('come back as they were left', () => {
    const storage = memory();
    createEffectSettings(() => storage).update({ volume: 0.15, muted: true });
    expect(createEffectSettings(() => storage).get()).toStrictEqual({
      volume: 0.15,
      muted: true,
      calm: false,
    });
  });

  test('tell those who listen, until they stop', () => {
    const settings = createEffectSettings(() => memory());
    const heard = vi.fn();
    const other = vi.fn();
    const stop = settings.subscribe(heard);
    settings.subscribe(other);
    settings.update({ muted: true });
    expect(heard).toHaveBeenCalledWith({ volume: 0.6, muted: true, calm: false });
    stop();
    settings.update({ muted: false });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(2);
  });

  test('last for the visit where the device gives no storage', () => {
    const settings = createEffectSettings(() => {
      throw new Error('blocked');
    });
    expect(settings.get()).toStrictEqual(DEFAULT_EFFECTS);
    settings.update({ volume: 0.3 });
    expect(settings.get().volume).toBe(0.3);
  });

  test('are the defaults where the storage cannot be read, and still change', () => {
    const settings = createEffectSettings(() => ({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {},
    }));
    expect(settings.get()).toStrictEqual(DEFAULT_EFFECTS);
    settings.update({ calm: true });
    expect(settings.get().calm).toBe(true);
  });

  test('change for the visit where the storage refuses to write', () => {
    const settings = createEffectSettings(() => ({
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    }));
    const heard = vi.fn();
    settings.subscribe(heard);
    expect(() => settings.update({ volume: 0.2 })).not.toThrow();
    expect(settings.get().volume).toBe(0.2);
    expect(heard).toHaveBeenCalledOnce();
  });

  test('a corrupt text is the defaults, and the next change writes it over', () => {
    const storage = memory('{oops');
    const settings = createEffectSettings(() => storage);
    expect(settings.get()).toStrictEqual(DEFAULT_EFFECTS);
    settings.update({ muted: true });
    expect(parseEffectSettings(storage.kept.get(EFFECTS_STORAGE_KEY) ?? null).muted).toBe(true);
  });
});
