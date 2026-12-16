import { expect, test } from 'vitest';
import { channelsOf, fillScaled } from '../../../src/ui/maps/tileKit';
import { recordingContext } from './fakeContext';

test('the channels of a colour in hex or as rgb', () => {
  expect(channelsOf('#6a9a4a')).toStrictEqual([106, 154, 74]);
  expect(channelsOf('rgb(10, 20, 30)')).toStrictEqual([10, 20, 30]);
  expect(channelsOf('rgb(10 20 30 / 0.5)')).toStrictEqual([10, 20, 30]);
  expect(channelsOf('plain')).toStrictEqual([]);
});

test('a fill scaled with the zoom is one path under a scale, put back after', () => {
  const ctx = recordingContext();
  fillScaled(ctx, 'paint', 2, (c, k) => c.rect(0, 0, 10 * k, 10 * k));
  expect(ctx.calls.map((call) => call.name)).toStrictEqual([
    'save',
    'scale',
    'beginPath',
    'rect',
    'fill',
    'restore',
  ]);
  expect(ctx.calls[1]?.args).toStrictEqual([2, 2]);
  expect(ctx.calls[3]?.args).toStrictEqual([0, 0, 5, 5]);
  expect(ctx.calls[4]?.fillStyle).toBe('paint');
});
