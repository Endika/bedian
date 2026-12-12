import { afterEach, expect, test, vi } from 'vitest';
import { fetchPut } from '../../../src/infrastructure/http/putObject';

afterEach(() => vi.unstubAllGlobals());

const HEADERS = { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' };

test('sends the bytes with a PUT and the signed headers, and is true for a success', async () => {
  const send = vi.fn(async () => new Response(null, { status: 200 }));
  const bytes = new Uint8Array([1, 2, 3]);
  expect(await fetchPut(send as never)('https://r2.test/u/a.webp?sig=1', HEADERS, bytes)).toBe(
    true,
  );
  expect(send).toHaveBeenCalledWith('https://r2.test/u/a.webp?sig=1', {
    method: 'PUT',
    headers: HEADERS,
    body: bytes,
  });
});

test('is false for an answer that is not a success', async () => {
  const send = async () => new Response(null, { status: 403 });
  expect(await fetchPut(send as never)('https://r2.test/x', HEADERS, new Uint8Array(1))).toBe(
    false,
  );
});

test('is false when the request never arrived', async () => {
  const send = async () => {
    throw new TypeError('Failed to fetch');
  };
  expect(await fetchPut(send as never)('https://r2.test/x', HEADERS, new Uint8Array(1))).toBe(
    false,
  );
});

test('uses the fetch of the page unless told otherwise', async () => {
  const send = vi.fn(async () => new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', send);
  expect(await fetchPut()('https://r2.test/x', HEADERS, new Uint8Array(1))).toBe(true);
  expect(send).toHaveBeenCalledTimes(1);
});
