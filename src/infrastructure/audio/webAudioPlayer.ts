import type { CueId, SoundPlayer } from '../../application/effects/SoundPlayer';
import { SOUND_FILES, soundFile, TAKES } from '../../application/effects/soundFiles';

/** A sound arriving when this many are playing is dropped. */
export const MAX_VOICES = 4;

/** So four voices at full volume do not clip. */
const HEADROOM = 0.45;

export type AudioEnv = {
  /** Throws where the browser has no audio. */
  create: () => AudioContext;
  random: () => number;
  load: (file: string) => Promise<ArrayBuffer>;
};

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  /** A file that failed to load is absent, and its take is never chosen. */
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
        // A missing or undecodable file leaves its sound with fewer takes, or none.
      }
    }),
  );
}

/** Silent until the first `unlock`, which must come from a gesture; nothing here can fail. */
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
        // No audio, or it will not start: the fight goes on without it.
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
