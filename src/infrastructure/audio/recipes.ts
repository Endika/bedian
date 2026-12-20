import type { CueId } from '../../application/effects/SoundPlayer';

/** A pitched part of a sound: a wave that glides from one frequency to another. */
export type Tone = {
  wave: 'sine' | 'triangle';
  /** Seconds after the start of the sound. */
  at: number;
  length: number;
  /** Seconds to rise from silence: never less than a few thousandths, so that nothing clicks. */
  attack: number;
  peak: number;
  from: number;
  to: number;
};

/** A breath of noise, filtered around a frequency that glides from one value to another. */
export type Breath = {
  wave: 'noise';
  filter: 'bandpass' | 'lowpass';
  q: number;
  at: number;
  length: number;
  attack: number;
  peak: number;
  from: number;
  to: number;
};

export type Layer = Tone | Breath;

/** Every sound is a few layers that start together or one after another; the player only has to draw them. */
export const RECIPES: Record<CueId, readonly Layer[]> = {
  // A string let go: a pluck that falls a little, and the air of the arrow.
  bow: [
    { wave: 'triangle', at: 0, length: 0.3, attack: 0.006, peak: 0.31, from: 220, to: 170 },
    { wave: 'sine', at: 0, length: 0.4, attack: 0.006, peak: 0.25, from: 440, to: 340 },
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 1.5,
      at: 0.02,
      length: 0.16,
      attack: 0.04,
      peak: 0.16,
      from: 2600,
      to: 1500,
    },
  ],
  // A weapon that spins through the air: a swell of wind that rises.
  whistle: [
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 1.5,
      at: 0,
      length: 0.36,
      attack: 0.12,
      peak: 0.7,
      from: 700,
      to: 1900,
    },
    { wave: 'sine', at: 0.04, length: 0.3, attack: 0.1, peak: 0.24, from: 600, to: 1100 },
  ],
  // Two notes a fifth apart that shine and fade, with a third higher and softer one after them.
  magic: [
    { wave: 'sine', at: 0, length: 0.5, attack: 0.03, peak: 0.24, from: 660, to: 700 },
    { wave: 'sine', at: 0.05, length: 0.45, attack: 0.03, peak: 0.18, from: 990, to: 1040 },
    { wave: 'triangle', at: 0.1, length: 0.3, attack: 0.03, peak: 0.09, from: 1320, to: 1400 },
  ],
  // A swish of steel that ends in a faint ring that is not a note.
  blade: [
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 0.8,
      at: 0,
      length: 0.22,
      attack: 0.05,
      peak: 0.5,
      from: 1800,
      to: 4200,
    },
    { wave: 'sine', at: 0.08, length: 0.4, attack: 0.008, peak: 0.26, from: 2093, to: 2093 },
    { wave: 'sine', at: 0.08, length: 0.3, attack: 0.008, peak: 0.15, from: 5300, to: 5300 },
  ],
  // A dull hit that a small speaker can still tell: a low drop and a mid knock.
  blow: [
    { wave: 'sine', at: 0, length: 0.22, attack: 0.006, peak: 0.43, from: 150, to: 55 },
    { wave: 'triangle', at: 0, length: 0.12, attack: 0.005, peak: 0.19, from: 280, to: 120 },
    {
      wave: 'noise',
      filter: 'lowpass',
      q: 0.7,
      at: 0,
      length: 0.08,
      attack: 0.005,
      peak: 0.16,
      from: 700,
      to: 300,
    },
  ],
  // Air that goes past and nothing more: no low part and no ring, it falls.
  miss: [
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 1,
      at: 0,
      length: 0.26,
      attack: 0.07,
      peak: 0.5,
      from: 2400,
      to: 700,
    },
    { wave: 'sine', at: 0.02, length: 0.2, attack: 0.05, peak: 0.27, from: 420, to: 260 },
  ],
  // The blow with a chime that climbs three notes over it.
  crit: [
    { wave: 'sine', at: 0, length: 0.25, attack: 0.006, peak: 0.36, from: 150, to: 55 },
    { wave: 'sine', at: 0.04, length: 0.35, attack: 0.008, peak: 0.18, from: 784, to: 784 },
    { wave: 'sine', at: 0.11, length: 0.35, attack: 0.008, peak: 0.18, from: 1175, to: 1175 },
    { wave: 'sine', at: 0.18, length: 0.4, attack: 0.008, peak: 0.18, from: 1568, to: 1568 },
  ],
  // Two sagging tones a half step apart, the way a toy runs out.
  fumble: [
    { wave: 'triangle', at: 0, length: 0.5, attack: 0.02, peak: 0.31, from: 330, to: 196 },
    { wave: 'sine', at: 0.05, length: 0.45, attack: 0.02, peak: 0.18, from: 247, to: 147 },
  ],
  // A gust that swells and dies down, with a low push under it and a crackle on top.
  fire: [
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 0.6,
      at: 0,
      length: 0.6,
      attack: 0.05,
      peak: 0.6,
      from: 300,
      to: 1100,
    },
    { wave: 'sine', at: 0, length: 0.45, attack: 0.02, peak: 0.34, from: 110, to: 50 },
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 2,
      at: 0.1,
      length: 0.4,
      attack: 0.03,
      peak: 0.14,
      from: 3200,
      to: 1600,
    },
  ],
  // A bright tap and a ring that stays: two high notes at once, higher than any other sound.
  shield: [
    {
      wave: 'noise',
      filter: 'bandpass',
      q: 2,
      at: 0,
      length: 0.05,
      attack: 0.005,
      peak: 0.3,
      from: 5200,
      to: 4800,
    },
    { wave: 'sine', at: 0.01, length: 0.45, attack: 0.006, peak: 0.24, from: 1397, to: 1397 },
    { wave: 'sine', at: 0.01, length: 0.35, attack: 0.006, peak: 0.14, from: 2093, to: 2093 },
  ],
  // Three soft notes that climb, gently: the opposite of a blow.
  heal: [
    { wave: 'sine', at: 0, length: 0.3, attack: 0.03, peak: 0.2, from: 523, to: 523 },
    { wave: 'sine', at: 0.1, length: 0.3, attack: 0.03, peak: 0.2, from: 659, to: 659 },
    { wave: 'triangle', at: 0.2, length: 0.5, attack: 0.04, peak: 0.16, from: 784, to: 800 },
  ],
  // A body that sags: a low note that goes down and keeps going, and a soft thud at the end of it.
  fall: [
    { wave: 'sine', at: 0, length: 0.6, attack: 0.02, peak: 0.36, from: 200, to: 45 },
    { wave: 'triangle', at: 0.05, length: 0.4, attack: 0.02, peak: 0.16, from: 130, to: 60 },
    {
      wave: 'noise',
      filter: 'lowpass',
      q: 0.7,
      at: 0.28,
      length: 0.1,
      attack: 0.008,
      peak: 0.2,
      from: 500,
      to: 200,
    },
  ],
};

/** How long each layer takes to go quiet after its length; it ends at exactly zero. */
export const TAIL = 0.01;
