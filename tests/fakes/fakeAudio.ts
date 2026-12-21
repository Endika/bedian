export class FakeNode {
  connected: FakeNode[] = [];
  onended: (() => void) | null = null;
  buffer: unknown = null;
  gain = { value: 0 };
  startedAt: number | null = null;
  startError: Error | null = null;
  connect(to: FakeNode) {
    this.connected.push(to);
    return to;
  }
  start(when: number) {
    if (this.startError) throw this.startError;
    this.startedAt = when;
  }
}

/** The part of an audio context that the player uses, recording what it is asked to build. */
export class FakeAudio {
  currentTime = 10;
  state: 'suspended' | 'running' | 'interrupted' = 'suspended';
  destination = new FakeNode();
  resumed = 0;
  gains: FakeNode[] = [];
  sources: FakeNode[] = [];
  resumeError: Error | null = null;
  gainError: Error | null = null;
  /** The buffers that `decodeAudioData` has made, by the bytes they came from. */
  decoded = new Map<ArrayBuffer, object>();
  undecodable = new Set<ArrayBuffer>();

  async resume() {
    this.resumed += 1;
    if (this.resumeError) throw this.resumeError;
    this.state = 'running';
  }
  async decodeAudioData(bytes: ArrayBuffer) {
    if (this.undecodable.has(bytes)) throw new Error('bad data');
    const buffer = { bytes };
    this.decoded.set(bytes, buffer);
    return buffer;
  }
  createGain() {
    if (this.gainError) throw this.gainError;
    const node = new FakeNode();
    this.gains.push(node);
    return node;
  }
  createBufferSource() {
    const node = new FakeNode();
    this.sources.push(node);
    return node;
  }
}
