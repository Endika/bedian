import { afterEach, describe, expect, test, vi } from 'vitest';
import { type PresignRequest, presignUrl } from '../../../src/server/assets/s3Presign';

afterEach(() => {
  vi.restoreAllMocks();
});

const credentials = {
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
};

const base = (): PresignRequest => ({
  method: 'GET',
  endpoint: 'https://examplebucket.s3.amazonaws.com',
  path: '/test.txt',
  expiresInSeconds: 86_400,
  at: new Date('2013-05-24T00:00:00Z'),
  region: 'us-east-1',
  service: 's3',
  credentials,
});

const parse = (url: string) => {
  const parsed = new URL(url);
  return { origin: parsed.origin, path: parsed.pathname, params: parsed.searchParams };
};

describe('presignUrl against the published examples', () => {
  test('the GET of the AWS documentation gives exactly its URL', async () => {
    expect(await presignUrl(base())).toBe(
      'https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256' +
        '&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request' +
        '&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host' +
        '&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404',
    );
  });

  test('the date has no milliseconds in it, and the expiry is what was asked', async () => {
    const url = await presignUrl({
      ...base(),
      at: new Date('2026-12-14T10:20:30.456Z'),
      expiresInSeconds: 300,
    });
    expect(parse(url).params.get('X-Amz-Date')).toBe('20261214T102030Z');
    expect(parse(url).params.get('X-Amz-Expires')).toBe('300');
    expect(parse(url).params.get('X-Amz-Credential')).toBe(
      'AKIAIOSFODNN7EXAMPLE/20261214/us-east-1/s3/aws4_request',
    );
  });
});

describe('presignUrl for a PUT with signed headers', () => {
  const put = (): PresignRequest => ({
    ...base(),
    method: 'PUT',
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': '1234',
      'Cache-Control': 'private, max-age=3600',
    },
  });

  test('lists the headers in order, lowercase, and signs them (checked with a second implementation)', async () => {
    const url = await presignUrl(put());
    expect(parse(url).params.get('X-Amz-SignedHeaders')).toBe(
      'cache-control;content-length;content-type;host',
    );
    expect(parse(url).params.get('X-Amz-Signature')).toBe(
      '6d6e442e3fb2ee3bdade2cb708d07e7570b9b9a4419bf446d93f119275dcfefd',
    );
  });

  test('changes the signature when any signed value changes', async () => {
    const signatureOf = async (request: PresignRequest) =>
      parse(await presignUrl(request)).params.get('X-Amz-Signature');
    const reference = await signatureOf(put());
    const variants: PresignRequest[] = [
      { ...put(), headers: { ...put().headers, 'Content-Length': '1235' } },
      { ...put(), headers: { ...put().headers, 'Content-Type': 'image/jpeg' } },
      { ...put(), headers: { ...put().headers, 'Cache-Control': 'public' } },
      { ...put(), method: 'GET' },
      { ...put(), path: '/other.txt' },
      { ...put(), endpoint: 'https://other.s3.amazonaws.com' },
      { ...put(), expiresInSeconds: 299 },
      { ...put(), at: new Date('2013-05-24T00:00:01Z') },
      { ...put(), region: 'auto' },
      { ...put(), service: 'sts' },
      { ...put(), credentials: { ...credentials, accessKeyId: 'ANOTHER-ACCESS-KEY' } },
      { ...put(), credentials: { ...credentials, secretAccessKey: 'nope' } },
      { ...put(), query: { 'list-type': '2' } },
    ];
    const signatures = await Promise.all(variants.map(signatureOf));
    expect(new Set([reference, ...signatures]).size).toBe(variants.length + 1);
  });

  test('trims the values and folds inner spaces before signing', async () => {
    const tidy = await presignUrl({ ...put(), headers: { 'Cache-Control': 'a b' } });
    const messy = await presignUrl({ ...put(), headers: { 'cache-control': '  a   b ' } });
    expect(messy).toBe(tidy);
  });
});

describe('presignUrl, the shape of the URL', () => {
  test('encodes each segment of the path once and keeps the slashes', async () => {
    const url = await presignUrl({ ...base(), path: "/bucket/u/ñ a/(x)*!'.webp" });
    expect(url.split('?')[0]).toBe(
      'https://examplebucket.s3.amazonaws.com/bucket/u/%C3%B1%20a/%28x%29%2A%21%27.webp',
    );
  });

  test('sorts the query by name, with the extra parameters among the signed ones', async () => {
    const url = await presignUrl({
      ...base(),
      query: { prefix: 'u/a b', 'list-type': '2', 'continuation-token': 'x+y' },
    });
    const query = url.split('?')[1] as string;
    expect(query.split('&').map((pair) => pair.split('=')[0])).toStrictEqual([
      'X-Amz-Algorithm',
      'X-Amz-Credential',
      'X-Amz-Date',
      'X-Amz-Expires',
      'X-Amz-SignedHeaders',
      'continuation-token',
      'list-type',
      'prefix',
      'X-Amz-Signature',
    ]);
    expect(query).toContain('prefix=u%2Fa%20b');
    expect(query).toContain('continuation-token=x%2By');
  });

  test('puts the signature last and keeps a port in the host it signs', async () => {
    const url = await presignUrl({ ...base(), endpoint: 'http://localhost:9000' });
    expect(url.startsWith('http://localhost:9000/test.txt?')).toBe(true);
    expect(url).toMatch(/&X-Amz-Signature=[0-9a-f]{64}$/);
    expect(parse(url).params.get('X-Amz-SignedHeaders')).toBe('host');
  });

  test('never makes the signing keys readable back out of Web Crypto', async () => {
    const importKey = vi.spyOn(crypto.subtle, 'importKey');
    await presignUrl(base());
    expect(importKey).toHaveBeenCalled();
    expect(importKey.mock.calls.every((call) => call[3] === false)).toBe(true);
  });

  test('is the same for the same request, every time', async () => {
    expect(await presignUrl(base())).toBe(await presignUrl(base()));
  });
});
