export const CUES = [
  'bow',
  'whistle',
  'magic',
  'blade',
  'blow',
  'miss',
  'crit',
  'fumble',
  'fire',
  'shield',
  'heal',
  'fall',
] as const;

export type CueId = (typeof CUES)[number];

export interface SoundPlayer {
  /** Browsers allow it only from a gesture; until then `play` is silent and nothing is queued. */
  unlock(): Promise<void>;
  /** Mono, `gain` 0 to 1. Never fails: without audio it is silent. */
  play(cue: CueId, gain: number, delayMs: number): void;
}
