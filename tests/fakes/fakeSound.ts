import type { CueId, SoundPlayer } from '../../src/application/effects/SoundPlayer';

export type FakeSound = SoundPlayer & {
  unlocks: number;
  played: { cue: CueId; gain: number; delayMs: number }[];
};

/** A player that remembers what it was asked and makes no sound. */
export function createFakeSound(): FakeSound {
  const fake: FakeSound = {
    unlocks: 0,
    played: [],
    async unlock() {
      fake.unlocks += 1;
    },
    play(cue, gain, delayMs) {
      fake.played.push({ cue, gain, delayMs });
    },
  };
  return fake;
}

/** A device that gives no storage: asking for it throws, as a browser that blocks it does. */
export const noStorage = (): never => {
  throw new Error('storage is blocked');
};
