/** The sounds of a fight: each is told apart from the others by how it starts, how it moves and how it ends. */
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
  /**
   * Creates or wakes the audio. The browser only allows it from a gesture of the person, and until
   * then `play` says nothing: what was asked before is lost, never kept for later.
   */
  unlock(): Promise<void>;
  /** Plays a sound `delayMs` from now, mono, at a `gain` between 0 and 1. It never fails: with no audio, it is silent. */
  play(cue: CueId, gain: number, delayMs: number): void;
}
