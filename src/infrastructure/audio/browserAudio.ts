import { withBase } from '../../application/navigation/paths';
import type { AudioEnv } from './webAudioPlayer';

/** The audio of this browser; where it has none, `create` throws and the player stays silent. */
export const browserAudio = (): AudioEnv => ({
  create: () => new AudioContext(),
  random: Math.random,
  load: async (file) => {
    const response = await fetch(withBase(`/sounds/${file}`));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response.arrayBuffer();
  },
});
