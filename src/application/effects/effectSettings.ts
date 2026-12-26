import { isObject } from '../../domain/shared/schema';
export type EffectSettings = {
  /** 0 to 1. */
  volume: number;
  muted: boolean;
  /** Still effects, even when the system does not ask for less motion. */
  calm: boolean;
};

export const EFFECTS_ENTRY = 'bedian.effects.v1';

export const DEFAULT_EFFECTS: EffectSettings = { volume: 0.6, muted: false, calm: false };

type Area = Pick<Storage, 'getItem' | 'setItem'>;

/** Asked each time: a throw on blocked storage reads as no storage. */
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

const volumeOf = (value: unknown): number =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : DEFAULT_EFFECTS.volume;

const flagOf = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/** Missing or invalid fields are the default. */
export function parseEffectSettings(raw: string | null): EffectSettings {
  const value = parsed(raw);
  const stored = isObject(value) ? value : {};
  return {
    volume: volumeOf(stored.volume),
    muted: flagOf(stored.muted, DEFAULT_EFFECTS.muted),
    calm: flagOf(stored.calm, DEFAULT_EFFECTS.calm),
  };
}

function readFrom(access: Access): EffectSettings {
  try {
    return parseEffectSettings(access().getItem(EFFECTS_ENTRY));
  } catch {
    return DEFAULT_EFFECTS;
  }
}

function writeTo(access: Access, settings: EffectSettings): void {
  try {
    access().setItem(EFFECTS_ENTRY, JSON.stringify(settings));
  } catch {
    // Private browsing may refuse writes; the choice still applies for this visit.
  }
}

/** Without storage they last until the page closes. */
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
