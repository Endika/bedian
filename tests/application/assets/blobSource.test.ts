import { expect, test } from 'vitest';
import { blobSource } from '../../../src/application/assets/blobSource';

const blob = new Blob([new Uint8Array([10, 20, 30, 40, 50])]);

test('reads only the first bytes asked', async () => {
  expect([...(await blobSource(blob).head(3))]).toStrictEqual([10, 20, 30]);
});

test('reads the whole file', async () => {
  expect([...(await blobSource(blob).all())]).toStrictEqual([10, 20, 30, 40, 50]);
});
