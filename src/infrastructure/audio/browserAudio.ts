import type { AudioEnv } from './webAudioPlayer';

/** The audio of this browser; where it has none, `create` throws and the player stays silent. */
export const browserAudio = (): AudioEnv => ({
  create: () => new AudioContext(),
  random: Math.random,
});
