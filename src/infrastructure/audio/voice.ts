import type { CueId } from '../../application/effects/SoundPlayer';
import { type Layer, RECIPES, TAIL } from './recipes';

/** Where a sound goes: the context that plays it, the way out, and the noise its breaths are cut from. */
export type Sink = { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer };

/** The floor of the fall of a sound, from which the last stretch goes to zero. */
const FLOOR = 0.0001;
/** Each time a sound is played its pitch moves by up to this fraction, so that it does not tire. */
const PITCH_SPREAD = 0.06;
/** Seconds into the noise where a breath may start. */
const NOISE_START = 0.5;

/** A second of noise, white and mono. */
export function noiseBuffer(ctx: BaseAudioContext, random: () => number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  buffer.copyToChannel(
    Float32Array.from({ length: ctx.sampleRate }, () => random() * 2 - 1),
    0,
  );
  return buffer;
}

function glide(param: AudioParam, from: number, to: number, start: number, end: number): void {
  param.setValueAtTime(from, start);
  param.exponentialRampToValueAtTime(to, end);
}

/** Silence, a soft rise to the peak, a fall that goes on to zero: nothing starts or ends with a click. */
function envelope(sink: Sink, layer: Layer, start: number, gain: number): GainNode {
  const node = sink.ctx.createGain();
  const end = start + layer.length;
  node.gain.setValueAtTime(0, start);
  node.gain.linearRampToValueAtTime(layer.peak * gain, start + layer.attack);
  node.gain.exponentialRampToValueAtTime(FLOOR, end);
  node.gain.linearRampToValueAtTime(0, end + TAIL);
  return node;
}

type Source = { node: AudioScheduledSourceNode; chain: AudioNode; begin: () => void };

function sourceOf(
  sink: Sink,
  layer: Layer,
  start: number,
  pitch: number,
  random: () => number,
): Source {
  const end = start + layer.length;
  if (layer.wave === 'noise') {
    const node = sink.ctx.createBufferSource();
    node.buffer = sink.noise;
    node.loop = true;
    const filter = sink.ctx.createBiquadFilter();
    filter.type = layer.filter;
    filter.Q.value = layer.q;
    glide(filter.frequency, layer.from * pitch, layer.to * pitch, start, end);
    node.connect(filter);
    return { node, chain: filter, begin: () => node.start(start, random() * NOISE_START) };
  }
  const node = sink.ctx.createOscillator();
  node.type = layer.wave;
  glide(node.frequency, layer.from * pitch, layer.to * pitch, start, end);
  return { node, chain: node, begin: () => node.start(start) };
}

/**
 * Schedules a sound at `when`, in seconds of the clock of the context, `gain` times as loud as its recipe
 * says. `done` is called once, when the last layer has ended.
 */
export function scheduleCue(
  sink: Sink,
  cue: CueId,
  when: number,
  gain: number,
  random: () => number,
  done: () => void,
): void {
  const pitch = 1 + (random() - 0.5) * PITCH_SPREAD;
  let remaining = RECIPES[cue].length;
  for (const layer of RECIPES[cue]) {
    const start = when + layer.at;
    const { node, chain, begin } = sourceOf(sink, layer, start, pitch, random);
    const fade = envelope(sink, layer, start, gain);
    chain.connect(fade);
    fade.connect(sink.out);
    node.onended = () => {
      remaining -= 1;
      if (remaining === 0) done();
    };
    begin();
    node.stop(start + layer.length + TAIL);
  }
}
