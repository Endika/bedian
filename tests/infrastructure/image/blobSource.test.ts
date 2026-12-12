import { expect, test } from 'vitest';
import { blobSource } from '../../../src/infrastructure/image/blobSource';

const blob = new Blob([new Uint8Array([10, 20, 30, 40, 50])]);

test('knows the size of the file without reading it', () => {
  expect(blobSource(blob).size).toBe(5);
});

test('reads only the first bytes asked', async () => {
  expect([...(await blobSource(blob).head(3))]).toStrictEqual([10, 20, 30]);
});

test('reads the whole file when it is shorter than the head asked', async () => {
  expect([...(await blobSource(blob).head(100))]).toStrictEqual([10, 20, 30, 40, 50]);
});

test('reads the whole file', async () => {
  expect([...(await blobSource(blob).all())]).toStrictEqual([10, 20, 30, 40, 50]);
});
