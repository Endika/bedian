import { describe, expect, test } from 'vitest';
import { bearerJwt, createResponder, parseJson, readLimited } from '../../src/server/http';
import { isUuid } from '../../src/server/ids';

const withAuth = (value?: string) =>
  new Request('https://x', { headers: value === undefined ? {} : { Authorization: value } });

describe('bearerJwt', () => {
  test('is the token of a bearer header with three parts', () => {
    expect(bearerJwt(withAuth('Bearer ey-J.a_b.c'))).toBe('ey-J.a_b.c');
  });

  test.each([undefined, 'Bearer a.b', 'bearer a.b.c', 'Bearer a.b.c d', 'a.b.c'])(
    'is nothing for %s',
    (value) => {
      expect(bearerJwt(withAuth(value))).toBeUndefined();
    },
  );
});

describe('parseJson', () => {
  test('reads JSON and gives null for anything else', () => {
    expect(parseJson('{"a":1}')).toStrictEqual({ a: 1 });
    expect(parseJson('{nope')).toBeNull();
    expect(parseJson('')).toBeNull();
  });
});

describe('readLimited', () => {
  const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
    new Request('https://x', { method: 'POST', body, headers });

  test('reads a body of exactly the limit, and an empty one as an empty text', async () => {
    expect(await readLimited(post('abcd'), 4)).toBe('abcd');
    expect(await readLimited(post(null), 4)).toBe('');
  });

  test('reads a letter whose bytes come in two pieces', async () => {
    const [first, second] = new TextEncoder().encode('ñ');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Uint8Array.of(first as number));
        controller.enqueue(Uint8Array.of(second as number));
        controller.close();
      },
    });
    const request = new Request('https://x', {
      method: 'POST',
      body,
      duplex: 'half',
    } as RequestInit);
    expect(await readLimited(request, 4)).toBe('ñ');
  });

  test('refuses one byte more, declared or read', async () => {
    expect(await readLimited(post('abcde'), 4)).toBeNull();
    expect(await readLimited(post('a', { 'Content-Length': '5' }), 4)).toBeNull();
    expect(await readLimited(post('abcd', { 'Content-Length': '4' }), 4)).toBe('abcd');
  });
});

describe('createResponder', () => {
  test('the preflight and the answers carry the origin, and the answers their type', async () => {
    const { preflight, json } = createResponder('https://o');
    const pre = preflight();
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('https://o');
    expect(pre.headers.get('Access-Control-Allow-Headers')).toBe(
      'authorization, apikey, content-type, x-client-info',
    );
    expect(pre.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(pre.headers.get('Vary')).toBe('Origin');
    const answer = json(418, { a: 1 });
    expect(answer.status).toBe(418);
    expect(answer.headers.get('Content-Type')).toBe('application/json');
    expect(answer.headers.get('Access-Control-Allow-Origin')).toBe('https://o');
    expect(await answer.json()).toStrictEqual({ a: 1 });
  });
});

describe('createResponder with extra headers', () => {
  test('puts them on the answers and not on the preflight', () => {
    const { preflight, json } = createResponder('https://o', { 'Cache-Control': 'no-store' });
    expect(json(200, {}).headers.get('Cache-Control')).toBe('no-store');
    expect(preflight().headers.get('Cache-Control')).toBeNull();
    expect(createResponder('https://o').json(200, {}).headers.get('Cache-Control')).toBeNull();
  });

  test('cannot replace the type of the answer', () => {
    const { json } = createResponder('https://o', { 'Content-Type': 'text/html' });
    expect(json(200, {}).headers.get('Content-Type')).toBe('application/json');
  });
});

describe('isUuid', () => {
  test('accepts a uuid of any case and nothing else', () => {
    expect(isUuid('a0000000-0000-4000-8000-00000000000A')).toBe(true);
    expect(isUuid('a0000000-0000-4000-8000-00000000000')).toBe(false);
    expect(isUuid('xa0000000-0000-4000-8000-000000000001')).toBe(false);
    expect(isUuid('a0000000-0000-4000-8000-000000000001x')).toBe(false);
    expect(isUuid(['a0000000-0000-4000-8000-000000000001'])).toBe(false);
  });
});
