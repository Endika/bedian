/** What the person chose for the effects of a fight, for this device. */
export type EffectSettings = {
  /** From 0 to 1. */
  volume: number;
  muted: boolean;
  /** The still version of the effects, also when the system does not ask for less motion. */
  calm: boolean;
};

export const EFFECTS_STORAGE_KEY = 'bedian.effects.v1';

export const DEFAULT_EFFECTS: EffectSettings = { volume: 0.6, muted: false, calm: false };

type Area = Pick<Storage, 'getItem' | 'setItem'>;

/** The storage of the device, asked for each time: some browsers throw when it is blocked, and that is read as no storage. */
export type Access = () => Area;

export type EffectSettingsStore = {
  get(): EffectSettings;
  update(change: Partial<EffectSettings>): void;
  subscribe(listener: (settings: EffectSettings) => void): () => void;
};

function parsed(raw: string | null): unknown {
  try {
    return JSON.parse(String(raw));
  } catch {
    // A text that is not JSON says nothing: every field is its default.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const volumeOf = (value: unknown): number =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : DEFAULT_EFFECTS.volume;

const flagOf = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/** What a text kept on the device says, field by field: what is missing or makes no sense is the default. */
export function parseEffectSettings(raw: string | null): EffectSettings {
  const value = parsed(raw);
  const stored = isRecord(value) ? value : {};
  return {
    volume: volumeOf(stored.volume),
    muted: flagOf(stored.muted, DEFAULT_EFFECTS.muted),
    calm: flagOf(stored.calm, DEFAULT_EFFECTS.calm),
  };
}

function readFrom(access: Access): EffectSettings {
  try {
    return parseEffectSettings(access().getItem(EFFECTS_STORAGE_KEY));
  } catch {
    return DEFAULT_EFFECTS;
  }
}

function writeTo(access: Access, settings: EffectSettings): void {
  try {
    access().setItem(EFFECTS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private browsing may refuse writes; the choice still applies for this visit.
  }
}

/**
 * The settings of this device, kept as the theme is: read once, written at every change. Where the
 * browser gives no storage, they last until the page is closed.
 */
export function createEffectSettings(access: Access): EffectSettingsStore {
  let settings = readFrom(access);
  const listeners = new Set<(settings: EffectSettings) => void>();
  return {
    get: () => settings,
    update(change) {
      settings = { ...settings, ...change };
      writeTo(access, settings);
      for (const listener of listeners) listener(settings);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
