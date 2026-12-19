import type { CueId, SoundPlayer } from '../../application/effects/SoundPlayer';
import { noiseBuffer, type Sink, scheduleCue } from './voice';

/** The most sounds that are heard at once; one that comes when there are as many is left out. */
export const MAX_VOICES = 4;

/** Room left under the top so that sounds that pile up do not clip: four of them at full volume still fit. */
const HEADROOM = 0.45;

export type AudioEnv = {
  /** Makes the audio context; it throws where the browser has none. */
  create: () => AudioContext;
  random: () => number;
};

type Engine = { ctx: AudioContext; sink: Sink };

function engineOf(ctx: AudioContext, random: () => number): Engine {
  const master = ctx.createGain();
  master.gain.value = HEADROOM;
  master.connect(ctx.destination);
  return { ctx, sink: { ctx, out: master, noise: noiseBuffer(ctx, random) } };
}

/**
 * The sounds of the fight made with Web Audio, none of them recorded. It does nothing until the first
 * `unlock`, which must come from a gesture, and nothing it does can fail: with no audio it is silent.
 */
export function createWebAudioPlayer({ create, random }: AudioEnv): SoundPlayer {
  let engine: Engine | null = null;
  let voices = 0;
  return {
    async unlock() {
      try {
        engine ??= engineOf(create(), random);
        if (engine.ctx.state !== 'running') await engine.ctx.resume();
      } catch {
        // No audio here, or it will not start: the fight goes on without it.
      }
    },
    play(cue: CueId, gain: number, delayMs: number) {
      if (engine === null || engine.ctx.state !== 'running' || voices >= MAX_VOICES) return;
      try {
        voices += 1;
        scheduleCue(engine.sink, cue, engine.ctx.currentTime + delayMs / 1000, gain, random, () => {
          voices -= 1;
        });
      } catch {
        voices -= 1;
      }
    },
  };
}
