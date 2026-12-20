import { describe, expect, test, vi } from 'vitest';
import { CUES } from '../../../src/application/effects/SoundPlayer';
import { type Layer, RECIPES, TAIL } from '../../../src/infrastructure/audio/recipes';
import { noiseBuffer, type Sink, scheduleCue } from '../../../src/infrastructure/audio/voice';
import {
  FakeAudio,
  type FakeBufferSource,
  type FakeFilter,
  type FakeGain,
  FakeNode,
  type FakeOscillator,
} from '../../fakes/fakeAudio';

const setup = () => {
  const audio = new FakeAudio();
  const out = new FakeNode('out');
  const noise = audio.createBuffer(1, 8, 8);
  const sink = { ctx: audio, out, noise } as unknown as Sink;
  return { audio, out, noise, sink };
};

const middle = () => 0.5;

type Built = {
  layer: Layer;
  node: FakeOscillator | FakeBufferSource;
  filter?: FakeFilter;
  fade: FakeGain;
};

/** The nodes of each layer of a sound, matched to the recipe that made them. */
function built(audio: FakeAudio, cue: (typeof CUES)[number]): Built[] {
  let tones = 0;
  let breaths = 0;
  return RECIPES[cue].map((layer, index) => {
    const fade = audio.gains[index] as FakeGain;
    if (layer.wave === 'noise') {
      const filter = audio.filters[breaths] as FakeFilter;
      const node = audio.sources[breaths] as FakeBufferSource;
      breaths += 1;
      return { layer, node, filter, fade };
    }
    const node = audio.oscillators[tones] as FakeOscillator;
    tones += 1;
    return { layer, node, fade };
  });
}

describe('a sound scheduled', () => {
  test.each(CUES)(
    '%s: every layer starts and stops where its recipe says, and rises and falls without a jump',
    (cue) => {
      const { audio, sink } = setup();
      scheduleCue(sink, cue, 3, 0.5, middle, () => {});
      for (const { layer, node, fade } of built(audio, cue)) {
        const start = 3 + layer.at;
        const end = start + layer.length;
        expect(node.started?.when).toBe(start);
        expect(node.stopped).toBeCloseTo(end + TAIL);
        const [begin, rise, fall, last] = fade.gain.ramps;
        expect(fade.gain.ramps).toHaveLength(4);
        expect(begin).toStrictEqual({ kind: 'set', value: 0, time: start });
        expect(rise?.kind).toBe('linear');
        expect(rise?.value).toBeCloseTo(layer.peak * 0.5);
        expect(rise?.time).toBeCloseTo(start + layer.attack);
        expect(fall?.kind).toBe('exponential');
        expect(fall?.value).toBeGreaterThan(0);
        expect(fall?.value).toBeLessThan(0.001);
        expect(fall?.time).toBeCloseTo(end);
        expect(last?.kind).toBe('linear');
        expect(last?.value).toBe(0);
        expect(last?.time).toBeCloseTo(end + TAIL);
      }
    },
  );

  test.each(CUES)('%s: the way through goes from the source to the way out', (cue) => {
    const { audio, out, sink } = setup();
    scheduleCue(sink, cue, 0, 1, middle, () => {});
    for (const { node, filter, fade } of built(audio, cue)) {
      if (filter) {
        expect(node.connected).toStrictEqual([filter]);
        expect(filter.connected).toStrictEqual([fade]);
      } else {
        expect(node.connected).toStrictEqual([fade]);
      }
      expect(fade.connected).toStrictEqual([out]);
    }
  });

  test.each(CUES)('%s: the tones glide and the breaths are cut from the noise', (cue) => {
    const { audio, noise, sink } = setup();
    scheduleCue(sink, cue, 2, 1, middle, () => {});
    for (const { layer, node, filter } of built(audio, cue)) {
      const start = 2 + layer.at;
      const glide = [
        { kind: 'set', value: layer.from, time: start },
        { kind: 'exponential', value: layer.to, time: start + layer.length },
      ];
      if (layer.wave === 'noise') {
        const source = node as FakeBufferSource;
        expect(source.buffer).toBe(noise);
        expect(source.loop).toBe(true);
        expect(filter?.type).toBe(layer.filter);
        expect(filter?.Q.value).toBe(layer.q);
        expect(filter?.frequency.ramps).toHaveLength(2);
        glide.forEach((ramp, i) => {
          expect(filter?.frequency.ramps[i]?.kind).toBe(ramp.kind);
          expect(filter?.frequency.ramps[i]?.value).toBeCloseTo(ramp.value);
          expect(filter?.frequency.ramps[i]?.time).toBeCloseTo(ramp.time);
        });
      } else {
        const tone = node as FakeOscillator;
        expect(tone.type).toBe(layer.wave);
        expect(tone.frequency.ramps).toHaveLength(2);
        glide.forEach((ramp, i) => {
          expect(tone.frequency.ramps[i]?.kind).toBe(ramp.kind);
          expect(tone.frequency.ramps[i]?.value).toBeCloseTo(ramp.value);
          expect(tone.frequency.ramps[i]?.time).toBeCloseTo(ramp.time);
        });
      }
    }
  });

  test('the gain scales what the recipe says', () => {
    const peaks = (gain: number) => {
      const { audio, sink } = setup();
      scheduleCue(sink, 'blow', 0, gain, middle, () => {});
      return audio.gains.map((fade) => fade.gain.ramps[1]?.value ?? 0);
    };
    const whole = peaks(1);
    const quarter = peaks(0.25);
    whole.forEach((peak, i) => {
      expect(peak).toBeGreaterThan(0);
      expect(quarter[i]).toBeCloseTo(peak / 4);
    });
  });

  test('each time the pitch moves a little, up to three hundredths either way, around the recipe', () => {
    const pitchWith = (random: number) => {
      const { audio, sink } = setup();
      scheduleCue(
        sink,
        'bow',
        0,
        1,
        () => random,
        () => {},
      );
      const tone = audio.oscillators[0] as FakeOscillator;
      return (tone.frequency.ramps[0]?.value ?? 0) / (RECIPES.bow[0]?.from ?? 1);
    };
    expect(pitchWith(0.5)).toBeCloseTo(1);
    expect(pitchWith(0)).toBeCloseTo(0.97);
    expect(pitchWith(1)).toBeCloseTo(1.03);
  });

  test('the end of the glide of a tone moves with the pitch too', () => {
    const { audio, sink } = setup();
    scheduleCue(
      sink,
      'bow',
      0,
      1,
      () => 1,
      () => {},
    );
    const tone = audio.oscillators[0] as FakeOscillator;
    expect(tone.frequency.ramps[1]?.value).toBeCloseTo((RECIPES.bow[0]?.to ?? 0) * 1.03);
  });

  test('the filters of the breaths move with the pitch too', () => {
    const { audio, sink } = setup();
    scheduleCue(
      sink,
      'whistle',
      0,
      1,
      () => 1,
      () => {},
    );
    expect(audio.filters[0]?.frequency.ramps[0]?.value).toBeCloseTo(
      (RECIPES.whistle[0]?.from ?? 0) * 1.03,
    );
    expect(audio.filters[0]?.frequency.ramps[1]?.value).toBeCloseTo(
      (RECIPES.whistle[0]?.to ?? 0) * 1.03,
    );
  });

  test('a breath starts at a different place of the noise each time, within its first half second', () => {
    const offsetWith = (random: number) => {
      const { audio, sink } = setup();
      scheduleCue(
        sink,
        'whistle',
        0,
        1,
        () => random,
        () => {},
      );
      return audio.sources[0]?.started?.offset;
    };
    expect(offsetWith(0)).toBe(0);
    expect(offsetWith(0.8)).toBeCloseTo(0.4);
    expect(offsetWith(1)).toBeCloseTo(0.5);
  });

  test('says it is done once, when the last of its layers has ended', () => {
    const { audio, sink } = setup();
    const done = vi.fn();
    scheduleCue(sink, 'crit', 0, 1, middle, done);
    const voices = audio.voices;
    expect(voices.length).toBe(RECIPES.crit.length);
    for (const voice of voices.slice(1)) voice.onended?.();
    expect(done).not.toHaveBeenCalled();
    voices[0]?.onended?.();
    expect(done).toHaveBeenCalledOnce();
  });
});

describe('the noise', () => {
  test('is a second long, mono, white, and moves between minus one and one', () => {
    const audio = new FakeAudio();
    audio.sampleRate = 4;
    const values = [0, 0.25, 0.5, 1];
    let next = 0;
    const buffer = noiseBuffer(audio as unknown as BaseAudioContext, () => values[next++] ?? 0);
    expect(audio.buffers[0]).toMatchObject({ channelCount: 1, length: 4, rate: 4 });
    expect(buffer).toBe(audio.buffers[0]);
    expect(Array.from(audio.buffers[0]?.channels[0] ?? new Float32Array())).toStrictEqual([
      -1, -0.5, 0, 1,
    ]);
  });
});
