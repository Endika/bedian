import { afterEach, expect, test, vi } from 'vitest';
import { browserAudio } from '../../../src/infrastructure/audio/browserAudio';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('makes the audio context of the browser', () => {
  const Context = vi.fn();
  vi.stubGlobal('AudioContext', Context);
  expect(browserAudio().create()).toBeInstanceOf(Context);
  expect(Context).toHaveBeenCalledOnce();
});

test('fails where the browser has none, which the player takes for silence', () => {
  vi.stubGlobal('AudioContext', undefined);
  expect(() => browserAudio().create()).toThrow();
});

test('takes its chance from the browser', () => {
  expect(browserAudio().random).toBe(Math.random);
});
