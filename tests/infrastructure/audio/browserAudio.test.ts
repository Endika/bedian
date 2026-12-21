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

test('loads a sound file from under the base path', async () => {
  const bytes = new ArrayBuffer(3);
  const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(browserAudio().load('blow-1.mp3')).resolves.toBe(bytes);
  expect(fetchMock).toHaveBeenCalledWith('/bedian/sounds/blow-1.mp3');
});

test('fails to load a file that is not there, which the player takes for silence', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }));
  await expect(browserAudio().load('blow-1.mp3')).rejects.toThrow('blow-1.mp3: 404');
});
