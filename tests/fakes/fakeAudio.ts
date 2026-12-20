export type Ramp = { kind: 'set' | 'linear' | 'exponential'; value: number; time: number };

class FakeParam {
  value = 0;
  ramps: Ramp[] = [];
  setValueAtTime(value: number, time: number) {
    this.ramps.push({ kind: 'set', value, time });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.ramps.push({ kind: 'linear', value, time });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.ramps.push({ kind: 'exponential', value, time });
    return this;
  }
}

export class FakeNode {
  connected: FakeNode[] = [];
  onended: (() => void) | null = null;
  started: { when: number; offset?: number | undefined } | null = null;
  stopped: number | null = null;
  readonly kind: string;
  constructor(kind: string) {
    this.kind = kind;
  }
  connect(to: FakeNode) {
    this.connected.push(to);
    return to;
  }
  start(when: number, offset?: number) {
    this.started = { when, offset };
  }
  stop(when: number) {
    this.stopped = when;
  }
}

export class FakeGain extends FakeNode {
  gain = new FakeParam();
  constructor() {
    super('gain');
  }
}

export class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency = new FakeParam();
  constructor() {
    super('oscillator');
  }
}

export class FakeBufferSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  constructor() {
    super('buffer');
  }
}

export class FakeFilter extends FakeNode {
  type = 'lowpass';
  Q = new FakeParam();
  frequency = new FakeParam();
  constructor() {
    super('filter');
  }
}

export class FakeBuffer {
  channels: Float32Array[] = [];
  copyToChannel(data: Float32Array, channel: number) {
    this.channels[channel] = data;
  }
}

/** The part of an audio context that the player uses, recording what it is asked to build. */
export class FakeAudio {
  sampleRate = 8;
  currentTime = 10;
  state: 'suspended' | 'running' | 'interrupted' = 'suspended';
  destination = new FakeNode('destination');
  resumed = 0;
  gains: FakeGain[] = [];
  oscillators: FakeOscillator[] = [];
  sources: FakeBufferSource[] = [];
  filters: FakeFilter[] = [];
  buffers: FakeBuffer[] = [];
  /** The nodes that make a sound, in the order they were built. */
  voices: (FakeOscillator | FakeBufferSource)[] = [];
  failAt: 'gain' | 'oscillator' | null = null;
  resumeError: Error | null = null;

  async resume() {
    this.resumed += 1;
    if (this.resumeError) throw this.resumeError;
    this.state = 'running';
  }
  createGain() {
    if (this.failAt === 'gain') throw new Error('closed');
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }
  createOscillator() {
    if (this.failAt === 'oscillator') throw new Error('closed');
    const node = new FakeOscillator();
    this.oscillators.push(node);
    this.voices.push(node);
    return node;
  }
  createBufferSource() {
    const node = new FakeBufferSource();
    this.sources.push(node);
    this.voices.push(node);
    return node;
  }
  createBiquadFilter() {
    const node = new FakeFilter();
    this.filters.push(node);
    return node;
  }
  createBuffer(channels: number, length: number, rate: number) {
    const buffer = Object.assign(new FakeBuffer(), { channelCount: channels, length, rate });
    this.buffers.push(buffer);
    return buffer;
  }
}
