import type { CueId, SoundPlayer } from '../../application/effects/SoundPlayer';
import { SOUND_FILES, soundFile, TAKES } from '../../application/effects/soundFiles';

/** The most sounds that are heard at once; one that comes when there are as many is left out. */
export const MAX_VOICES = 4;

/** Room left under the top so that sounds that pile up do not clip: four of them at full volume still fit. */
const HEADROOM = 0.45;

export type AudioEnv = {
  /** Makes the audio context; it throws where the browser has none. */
  create: () => AudioContext;
  random: () => number;
  /** The bytes of a sound file; it rejects when they cannot be had. */
  load: (file: string) => Promise<ArrayBuffer>;
};

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  /** The files that were decoded; one that could not be loaded is not here, and its take is never chosen. */
  decoded: Map<string, AudioBuffer>;
  loading: Promise<void> | null;
};

function engineOf(ctx: AudioContext): Engine {
  const master = ctx.createGain();
  master.gain.value = HEADROOM;
  master.connect(ctx.destination);
  return { ctx, master, decoded: new Map(), loading: null };
}

async function fetchAll(engine: Engine, load: AudioEnv['load']): Promise<void> {
  await Promise.all(
    SOUND_FILES.map(async (file) => {
      try {
        engine.decoded.set(file, await engine.ctx.decodeAudioData(await load(file)));
      } catch {
        // A file that is missing or cannot be decoded leaves its sound with fewer takes, or none.
      }
    }),
  );
}

/**
 * The sounds of the fight, recorded. It does nothing until the first `unlock`, which must come from a gesture
 * and which loads the files once; nothing it does can fail: with no audio, or no file, it is silent.
 */
export function createWebAudioPlayer(env: AudioEnv): SoundPlayer {
  let engine: Engine | null = null;
  let voices = 0;

  const takeOf = (cue: CueId, current: Engine): AudioBuffer | undefined => {
    const ready = TAKES[cue]
      .map((take) => current.decoded.get(soundFile(cue, take)))
      .filter((buffer) => buffer !== undefined);
    return ready[Math.floor(env.random() * ready.length)];
  };

  return {
    async unlock() {
      try {
        engine ??= engineOf(env.create());
        if (engine.ctx.state !== 'running') await engine.ctx.resume();
        engine.loading ??= fetchAll(engine, env.load);
        await engine.loading;
      } catch {
        // No audio here, or it will not start: the fight goes on without it.
      }
    },
    play(cue: CueId, gain: number, delayMs: number) {
      if (engine === null || engine.ctx.state !== 'running' || voices >= MAX_VOICES) return;
      const buffer = takeOf(cue, engine);
      if (buffer === undefined) return;
      try {
        const source = engine.ctx.createBufferSource();
        source.buffer = buffer;
        const level = engine.ctx.createGain();
        level.gain.value = gain;
        source.connect(level);
        level.connect(engine.master);
        source.onended = () => {
          voices -= 1;
        };
        source.start(engine.ctx.currentTime + delayMs / 1000);
        voices += 1;
      } catch {
        // Nothing was heard.
      }
    },
  };
}
