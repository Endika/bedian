import { existsSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { CUES } from '../../../src/application/effects/SoundPlayer';
import { SOUND_FILES, soundFile, TAKES } from '../../../src/application/effects/soundFiles';
import { createWebAudioPlayer, MAX_VOICES } from '../../../src/infrastructure/audio/webAudioPlayer';
import { FakeAudio } from '../../fakes/fakeAudio';

function player(options: { audio?: FakeAudio; random?: () => number; missing?: string[] } = {}) {
  const audio = options.audio ?? new FakeAudio();
  const missing = options.missing ?? [];
  const load = vi.fn(async (file: string) => {
    if (missing.includes(file)) throw new Error('404');
    return Object.assign(new ArrayBuffer(1), { file });
  });
  const create = vi.fn(() => audio as unknown as AudioContext);
  const sound = createWebAudioPlayer({ create, random: options.random ?? (() => 0), load });
  return { audio, create, load, sound };
}

async function awake(options: Parameters<typeof player>[0] = {}) {
  const made = player(options);
  await made.sound.unlock();
  return made;
}

const file = (buffer: unknown) => (buffer as { bytes: { file: string } }).bytes.file;

describe('the files', () => {
  test('every sound has takes, and every take has its file', () => {
    for (const cue of CUES) expect(TAKES[cue].length).toBeGreaterThan(0);
    expect(SOUND_FILES).toHaveLength(CUES.reduce((sum, cue) => sum + TAKES[cue].length, 0));
    const missing = SOUND_FILES.filter((name) => !existsSync(`public/sounds/${name}`));
    expect(missing).toStrictEqual([]);
  });

  test('names the file after the sound and the take', () => {
    expect(soundFile('blow', 3)).toBe('blow-3.mp3');
  });
});

describe('before the first gesture', () => {
  test('nothing is created or loaded, and what is asked is lost', async () => {
    const { audio, create, load, sound } = player();
    sound.play('blow', 1, 0);
    expect(create).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    await sound.unlock();
    expect(audio.sources).toHaveLength(0);
  });
});

describe('waking it', () => {
  test('creates the audio once, loads every file once, and wakes it when it sleeps', async () => {
    const { audio, create, load, sound } = player();
    await sound.unlock();
    await sound.unlock();
    expect(create).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledTimes(SOUND_FILES.length);
    expect(audio.resumed).toBe(1);
    expect(audio.state).toBe('running');
  });

  test('does not wake what is awake, and wakes it again after a call has put it to sleep', async () => {
    const { audio, sound } = await awake();
    audio.state = 'interrupted';
    await sound.unlock();
    expect(audio.resumed).toBe(2);
  });

  test('has a master gain that leaves room under the top for sounds that pile up', async () => {
    const { audio } = await awake();
    const [master] = audio.gains;
    expect(master?.connected).toStrictEqual([audio.destination]);
    expect(master?.gain.value).toBeGreaterThan(0);
    expect(master?.gain.value).toBeLessThan(1);
  });

  test('is silent where the browser has no audio, and does not fail', async () => {
    const sound = createWebAudioPlayer({
      create: () => {
        throw new ReferenceError('AudioContext is not defined');
      },
      random: () => 0,
      load: async () => new ArrayBuffer(1),
    });
    await expect(sound.unlock()).resolves.toBeUndefined();
    expect(() => sound.play('blow', 1, 0)).not.toThrow();
  });

  test('does not fail when the audio will not wake, and is silent', async () => {
    const audio = new FakeAudio();
    audio.resumeError = new Error('not allowed');
    const { sound } = player({ audio });
    await expect(sound.unlock()).resolves.toBeUndefined();
    sound.play('blow', 1, 0);
    expect(audio.sources).toHaveLength(0);
  });

  test('tries again at the next gesture if the audio could not be made', async () => {
    const audio = new FakeAudio();
    audio.gainError = new Error('closed');
    const { sound } = player({ audio });
    await sound.unlock();
    audio.gainError = null;
    await sound.unlock();
    sound.play('blow', 1, 0);
    expect(audio.sources).toHaveLength(1);
  });
});

describe('the takes', () => {
  test('one is chosen at random among those of the sound', async () => {
    const seen = new Set<string>();
    for (const random of [0, 0.3, 0.6, 0.99]) {
      const { audio, sound } = await awake({ random: () => random });
      sound.play('blow', 1, 0);
      seen.add(file(audio.sources[0]?.buffer));
    }
    expect([...seen].sort()).toStrictEqual(TAKES.blow.map((take) => soundFile('blow', take)));
  });

  test('a sound with a single take always plays it', async () => {
    const { audio, sound } = await awake({ random: () => 0.99 });
    sound.play('bow', 1, 0);
    expect(file(audio.sources[0]?.buffer)).toBe('bow-2.mp3');
  });

  test('a take that cannot be loaded is never chosen', async () => {
    const { audio, sound } = await awake({
      missing: ['blow-1.mp3', 'blow-4.mp3'],
      random: () => 0.99,
    });
    for (const _ of [1, 2]) sound.play('blow', 1, 0);
    expect(audio.sources.map((source) => file(source.buffer))).toStrictEqual([
      'blow-3.mp3',
      'blow-3.mp3',
    ]);
  });

  test('a take that cannot be decoded is never chosen', async () => {
    const audio = new FakeAudio();
    const decode = audio.decodeAudioData.bind(audio);
    audio.decodeAudioData = async (data) => {
      if ((data as unknown as { file: string }).file === 'blow-3.mp3') throw new Error('bad');
      return decode(data);
    };
    const { sound } = await awake({ audio, random: () => 0.99 });
    sound.play('blow', 1, 0);
    expect(file(audio.sources[0]?.buffer)).toBe('blow-4.mp3');
  });

  test('a sound with no take that loaded is silent, and does not fail', async () => {
    const { audio, sound } = await awake({ missing: [soundFile('bow', 2)] });
    expect(() => sound.play('bow', 1, 0)).not.toThrow();
    expect(audio.sources).toHaveLength(0);
  });
});

describe('playing', () => {
  test.each(['suspended', 'interrupted'] as const)(
    'is silent while the audio is %s',
    async (state) => {
      const { audio, sound } = await awake();
      audio.state = state;
      sound.play('blow', 1, 0);
      expect(audio.sources).toHaveLength(0);
    },
  );

  test('starts at the time of the clock, later by the delay in milliseconds', async () => {
    const { audio, sound } = await awake();
    audio.currentTime = 7;
    sound.play('blow', 1, 250);
    sound.play('blow', 1, 0);
    expect(audio.sources.map((source) => source.startedAt)).toStrictEqual([7.25, 7]);
  });

  test('plays with the gain it is given, through the master gain', async () => {
    const { audio, sound } = await awake();
    sound.play('crit', 0.5, 0);
    const [master, level] = audio.gains;
    expect(level?.gain.value).toBe(0.5);
    expect(audio.sources[0]?.connected).toStrictEqual([level]);
    expect(level?.connected).toStrictEqual([master]);
  });
});

describe('the voices', () => {
  const playMany = (sound: ReturnType<typeof player>['sound'], times: number, delay = 0) => {
    for (let i = 0; i < times; i += 1) sound.play('blow', 1, delay);
  };

  test('are four at most at once, and the fifth is left out', async () => {
    const { audio, sound } = await awake();
    playMany(sound, MAX_VOICES + 1);
    expect(audio.sources).toHaveLength(MAX_VOICES);
    expect(MAX_VOICES).toBe(4);
  });

  test('a sound that is delayed counts from the moment it is asked', async () => {
    const { audio, sound } = await awake();
    playMany(sound, MAX_VOICES, 500);
    sound.play('miss', 1, 0);
    expect(audio.sources).toHaveLength(MAX_VOICES);
  });

  test('one that has ended makes room for the next, and only one', async () => {
    const { audio, sound } = await awake();
    playMany(sound, MAX_VOICES);
    audio.sources[0]?.onended?.();
    playMany(sound, 2);
    expect(audio.sources).toHaveLength(MAX_VOICES + 1);
  });

  test('a sound that fails to start is not heard, does not fail, and leaves no voice taken', async () => {
    const { audio, sound } = await awake();
    const make = audio.createBufferSource.bind(audio);
    audio.createBufferSource = () => {
      const node = make();
      node.startError = new Error('closed');
      return node;
    };
    for (let i = 0; i < MAX_VOICES + 2; i += 1)
      expect(() => sound.play('blow', 1, 0)).not.toThrow();
    audio.createBufferSource = make;
    playMany(sound, MAX_VOICES);
    expect(audio.sources.filter((source) => source.startedAt !== null)).toHaveLength(MAX_VOICES);
  });
});
