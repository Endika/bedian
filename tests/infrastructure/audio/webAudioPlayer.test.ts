import { describe, expect, test, vi } from 'vitest';
import type { CUES } from '../../../src/application/effects/SoundPlayer';
import { RECIPES, TAIL } from '../../../src/infrastructure/audio/recipes';
import { createWebAudioPlayer, MAX_VOICES } from '../../../src/infrastructure/audio/webAudioPlayer';
import { FakeAudio } from '../../fakes/fakeAudio';

const middle = () => 0.5;

function player(audio = new FakeAudio()) {
  const create = vi.fn(() => audio as unknown as AudioContext);
  return { audio, create, sound: createWebAudioPlayer({ create, random: middle }) };
}

async function awake(audio = new FakeAudio()) {
  const made = player(audio);
  await made.sound.unlock();
  return made;
}

const layersOf = (cue: (typeof CUES)[number]) => RECIPES[cue].length;

describe('before the first gesture', () => {
  test('nothing is created, and what is asked is lost', () => {
    const { audio, create, sound } = player();
    sound.play('blow', 1, 0);
    expect(create).not.toHaveBeenCalled();
    expect(audio.voices).toHaveLength(0);
  });

  test('what was asked before is not kept for later', async () => {
    const { audio, sound } = player();
    sound.play('blow', 1, 0);
    await sound.unlock();
    expect(audio.voices).toHaveLength(0);
  });
});

describe('waking it', () => {
  test('creates the audio once, and wakes it when it sleeps', async () => {
    const { audio, create, sound } = player();
    await sound.unlock();
    await sound.unlock();
    expect(create).toHaveBeenCalledOnce();
    expect(audio.resumed).toBe(1);
    expect(audio.state).toBe('running');
  });

  test('does not wake what is awake', async () => {
    const audio = new FakeAudio();
    audio.state = 'running';
    const { sound } = player(audio);
    await sound.unlock();
    expect(audio.resumed).toBe(0);
  });

  test('wakes it again after a call has put it to sleep', async () => {
    const { audio, sound } = await awake();
    audio.state = 'interrupted';
    await sound.unlock();
    expect(audio.resumed).toBe(2);
    expect(audio.state).toBe('running');
  });

  test('has a master gain that leaves room under the top for sounds that pile up', async () => {
    const { audio } = await awake();
    const [master] = audio.gains;
    expect(master?.connected).toStrictEqual([audio.destination]);
    expect(master?.gain.value).toBeGreaterThan(0);
    expect(master?.gain.value).toBeLessThan(1);
  });

  test('sends every sound through the master gain', async () => {
    const { audio, sound } = await awake();
    sound.play('crit', 1, 0);
    const [master, ...fades] = audio.gains;
    expect(fades).toHaveLength(layersOf('crit'));
    for (const fade of fades) expect(fade.connected).toStrictEqual([master]);
  });

  test('has a second of noise ready for the breaths', async () => {
    const { audio } = await awake();
    expect(audio.buffers).toHaveLength(1);
    expect(audio.buffers[0]?.channels[0]).toHaveLength(audio.sampleRate);
  });

  test('is silent where the browser has no audio, and does not fail', async () => {
    const sound = createWebAudioPlayer({
      create: () => {
        throw new ReferenceError('AudioContext is not defined');
      },
      random: middle,
    });
    await expect(sound.unlock()).resolves.toBeUndefined();
    expect(() => sound.play('blow', 1, 0)).not.toThrow();
  });

  test('tries again at the next gesture if the audio could not be made', async () => {
    const audio = new FakeAudio();
    let broken = true;
    const sound = createWebAudioPlayer({
      create: () => {
        if (broken) throw new Error('not yet');
        return audio as unknown as AudioContext;
      },
      random: middle,
    });
    await sound.unlock();
    broken = false;
    await sound.unlock();
    sound.play('blow', 1, 0);
    expect(audio.voices.length).toBeGreaterThan(0);
  });

  test('does not fail when the audio will not wake', async () => {
    const audio = new FakeAudio();
    audio.resumeError = new Error('not allowed');
    const { sound } = player(audio);
    await expect(sound.unlock()).resolves.toBeUndefined();
    sound.play('blow', 1, 0);
    expect(audio.voices).toHaveLength(0);
  });

  test('does not fail when the master cannot be made, and tries again', async () => {
    const audio = new FakeAudio();
    audio.failAt = 'gain';
    const { sound } = player(audio);
    await expect(sound.unlock()).resolves.toBeUndefined();
    audio.failAt = null;
    await sound.unlock();
    sound.play('blow', 1, 0);
    expect(audio.voices.length).toBeGreaterThan(0);
  });
});

describe('playing', () => {
  test.each(['suspended', 'interrupted'] as const)(
    'is silent while the audio is %s',
    async (state) => {
      const { audio, sound } = await awake();
      audio.state = state;
      sound.play('blow', 1, 0);
      expect(audio.voices).toHaveLength(0);
    },
  );

  test('puts the sound at the time of the clock, and later by the delay in milliseconds', async () => {
    const { audio, sound } = await awake();
    audio.currentTime = 7;
    sound.play('blow', 1, 250);
    expect(audio.voices[0]?.started?.when).toBeCloseTo(7.25 + RECIPES.blow[0]!.at);
    expect(audio.oscillators[0]?.stopped).toBeCloseTo(7.25 + RECIPES.blow[0]!.length + TAIL);
  });

  test('without delay it starts now', async () => {
    const { audio, sound } = await awake();
    audio.currentTime = 7;
    sound.play('blow', 1, 0);
    expect(audio.oscillators[0]?.started?.when).toBe(7);
  });

  test('plays what it is asked, with the gain it is given', async () => {
    const { audio, sound } = await awake();
    sound.play('crit', 0.5, 0);
    expect(audio.voices).toHaveLength(layersOf('crit'));
    expect(audio.gains[1]?.gain.ramps[1]?.value).toBeCloseTo(RECIPES.crit[0]!.peak * 0.5);
  });

  test('keeps the pitch moving a little each time, as the browser gives it', async () => {
    const audio = new FakeAudio();
    const sound = createWebAudioPlayer({
      create: () => audio as unknown as AudioContext,
      random: () => 0,
    });
    await sound.unlock();
    sound.play('bow', 1, 0);
    expect(audio.oscillators[0]?.frequency.ramps[0]?.value).toBeCloseTo(
      RECIPES.bow[0]!.from * 0.97,
    );
  });
});

describe('the voices', () => {
  const voicesOf = (audio: FakeAudio) => audio.voices.length;

  test('are four at most at once, and the fifth is left out', async () => {
    const { audio, sound } = await awake();
    for (let i = 0; i < MAX_VOICES; i += 1) sound.play('blow', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow'));
    sound.play('blow', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow'));
    expect(MAX_VOICES).toBe(4);
  });

  test('a sound that is delayed counts from the moment it is asked', async () => {
    const { audio, sound } = await awake();
    for (let i = 0; i < MAX_VOICES; i += 1) sound.play('blow', 1, 500);
    sound.play('miss', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow'));
  });

  test('one that has ended makes room for the next', async () => {
    const { audio, sound } = await awake();
    for (let i = 0; i < MAX_VOICES; i += 1) sound.play('blow', 1, 0);
    for (const voice of audio.voices.slice(0, layersOf('blow'))) voice.onended?.();
    sound.play('blow', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow') + layersOf('blow'));
    sound.play('blow', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow') + layersOf('blow'));
  });

  test('one still has voice while any of its layers goes on', async () => {
    const { audio, sound } = await awake();
    for (let i = 0; i < MAX_VOICES; i += 1) sound.play('blow', 1, 0);
    for (const voice of audio.voices.slice(0, layersOf('blow') - 1)) voice.onended?.();
    sound.play('blow', 1, 0);
    expect(voicesOf(audio)).toBe(MAX_VOICES * layersOf('blow'));
  });

  test('a sound that fails in the making is not heard, does not fail, and leaves no voice taken', async () => {
    const { audio, sound } = await awake();
    audio.failAt = 'oscillator';
    for (let i = 0; i < MAX_VOICES + 2; i += 1)
      expect(() => sound.play('blow', 1, 0)).not.toThrow();
    audio.failAt = null;
    sound.play('blow', 1, 0);
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });
});
