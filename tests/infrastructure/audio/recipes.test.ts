import { describe, expect, test } from 'vitest';
import { CUES } from '../../../src/application/effects/SoundPlayer';
import { type Layer, RECIPES, TAIL } from '../../../src/infrastructure/audio/recipes';

const NYQUIST = 22050;
const layers = (): [string, Layer][] =>
  CUES.flatMap((cue) =>
    RECIPES[cue].map((layer, index): [string, Layer] => [`${cue} ${index}`, layer]),
  );

describe('the recipes of the sounds', () => {
  test('there is one for each sound, and no other', () => {
    expect(Object.keys(RECIPES).sort()).toStrictEqual([...CUES].sort());
    for (const cue of CUES) expect(RECIPES[cue].length).toBeGreaterThan(0);
  });

  test.each(layers())(
    '%s starts softly: it rises over a few thousandths of a second at least, never at once',
    (_, layer) => {
      expect(layer.attack).toBeGreaterThanOrEqual(0.005);
      expect(layer.attack).toBeLessThan(layer.length);
    },
  );

  test.each(layers())('%s sounds below the top, and above silence', (_, layer) => {
    expect(layer.peak).toBeGreaterThan(0);
    expect(layer.peak).toBeLessThanOrEqual(1);
  });

  test.each(layers())(
    '%s glides between two frequencies that a speaker and an ear can use',
    (_, layer) => {
      for (const hertz of [layer.from, layer.to]) {
        expect(hertz).toBeGreaterThan(20);
        expect(hertz).toBeLessThan(NYQUIST);
      }
    },
  );

  test.each(layers())('%s starts when its sound does or after, and lasts', (_, layer) => {
    expect(layer.at).toBeGreaterThanOrEqual(0);
    expect(layer.length).toBeGreaterThan(0);
  });

  test.each(layers())('%s is a kind of wave that the player knows', (_, layer) => {
    expect(['sine', 'triangle', 'noise']).toContain(layer.wave);
    if (layer.wave === 'noise') {
      expect(['bandpass', 'lowpass']).toContain(layer.filter);
      expect(layer.q).toBeGreaterThan(0);
    }
  });

  test.each(CUES)(
    '%s is under 1.2 seconds, so that it never tires nor overlaps its successor for long',
    (cue) => {
      const ends = RECIPES[cue].map((layer) => layer.at + layer.length + TAIL);
      expect(Math.max(...ends)).toBeLessThan(1.2);
    },
  );

  test('the tail is short enough to be no more than a click away, and long enough to be one', () => {
    expect(TAIL).toBeGreaterThanOrEqual(0.005);
    expect(TAIL).toBeLessThanOrEqual(0.05);
  });

  test('no two sounds are the same', () => {
    const recipes = CUES.map((cue) => JSON.stringify(RECIPES[cue]));
    expect(new Set(recipes).size).toBe(CUES.length);
  });
});
