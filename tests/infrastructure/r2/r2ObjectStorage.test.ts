import { describe, expect, test } from 'vitest';
import { createR2ObjectStorage, type Fetch } from '../../../src/infrastructure/r2/r2ObjectStorage';
import { presignUrl } from '../../../src/server/assets/s3Presign';

const ENV = {
  accessKeyId: 'AKIDEXAMPLE',
  secretAccessKey: 'secret-example',
  accountId: 'acct123',
  bucket: 'bedian-files',
};
const NOW = new Date('2026-12-21T10:30:00.000Z');
const ENDPOINT = 'https://acct123.eu.r2.cloudflarestorage.com';

type Seen = {
  url: string;
  method: string | undefined;
  headers: Record<string, string> | undefined;
};

function setup(respond: (url: URL, seen: Seen) => Response | Promise<Response> | Error) {
  const seen: Seen[] = [];
  const fetchUrl: Fetch = async (url, init) => {
    const entry = { url, method: init?.method, headers: init?.headers };
    seen.push(entry);
    const answer = await respond(new URL(url), entry);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const storage = createR2ObjectStorage(ENV, fetchUrl, () => NOW);
  return { storage, seen };
}

const reply = (status: number, body = '', headers: Record<string, string> = {}) =>
  new Response(status === 204 || status === 304 ? null : body, { status, headers });

const expected = (request: Partial<Parameters<typeof presignUrl>[0]> & { path: string }) =>
  presignUrl({
    method: 'GET',
    endpoint: ENDPOINT,
    expiresInSeconds: 60,
    at: NOW,
    region: 'auto',
    service: 's3',
    credentials: { accessKeyId: ENV.accessKeyId, secretAccessKey: ENV.secretAccessKey },
    ...request,
  });

const listXml = (keys: string[], next?: string) =>
  `<?xml version="1.0"?><ListBucketResult>${keys.map((key) => `<Contents><Key>${key}</Key></Contents>`).join('')}<IsTruncated>${next ? 'true' : 'false'}</IsTruncated>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ''}</ListBucketResult>`;

describe('presigning', () => {
  test('a PUT signs the type, the length and the cache control for the time asked, in the bucket path', async () => {
    const { storage, seen } = setup(() => reply(200));
    const url = await storage.presignPut(
      'u/ana/f1.webp',
      { type: 'image/webp', bytes: 1234, cacheControl: 'private, max-age=3600' },
      300,
      NOW,
    );
    expect(url).toBe(
      await expected({
        method: 'PUT',
        path: '/bedian-files/u/ana/f1.webp',
        expiresInSeconds: 300,
        headers: {
          'Content-Type': 'image/webp',
          'Content-Length': '1234',
          'Cache-Control': 'private, max-age=3600',
        },
      }),
    );
    expect(url).toContain(
      'X-Amz-SignedHeaders=cache-control%3Bcontent-length%3Bcontent-type%3Bhost',
    );
    expect(url).toContain('%2Fauto%2Fs3%2Faws4_request');
    expect(seen).toStrictEqual([]);
  });

  test('a GET is signed at the date given, not at the clock', async () => {
    const { storage } = setup(() => reply(200));
    const signedAt = new Date('2026-12-21T10:00:00.000Z');
    expect(await storage.presignGet('u/ana/f1.webp', signedAt, 7200)).toBe(
      await expected({ path: '/bedian-files/u/ana/f1.webp', at: signedAt, expiresInSeconds: 7200 }),
    );
  });
});

describe('head', () => {
  test('asks with a signed HEAD of a minute and reads the size and the type', async () => {
    const { storage, seen } = setup(() =>
      reply(200, '', { 'Content-Length': '77', 'Content-Type': 'image/webp' }),
    );
    expect(await storage.head('u/ana/f1.webp')).toStrictEqual({ bytes: 77, type: 'image/webp' });
    expect(seen).toStrictEqual([
      {
        url: await expected({ method: 'HEAD', path: '/bedian-files/u/ana/f1.webp' }),
        method: 'HEAD',
        headers: undefined,
      },
    ]);
  });

  test('an object that is not there is null', async () => {
    expect(await setup(() => reply(404)).storage.head('k')).toBeNull();
  });

  test('a missing type is the empty text, and any other answer is a failure that says nothing more', async () => {
    const found = await setup(() => new Response(null, { status: 200 })).storage.head('k');
    expect(found?.type).toBe('');
    await expect(
      setup(() => reply(403, 'SignatureDoesNotMatch')).storage.head('k'),
    ).rejects.toStrictEqual(new Error('storage unavailable'));
  });
});

describe('readStart', () => {
  test('asks for the first bytes of the range and returns at most that many', async () => {
    const { storage, seen } = setup(() => reply(206, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
    const bytes = await storage.readStart('u/ana/f1.webp', 16);
    expect(new TextDecoder().decode(bytes ?? new Uint8Array())).toBe('ABCDEFGHIJKLMNOP');
    expect(seen[0]).toStrictEqual({
      url: await expected({ path: '/bedian-files/u/ana/f1.webp' }),
      method: 'GET',
      headers: { Range: 'bytes=0-15' },
    });
  });

  test('a short object gives what it has', async () => {
    const bytes = await setup(() => reply(200, 'abc')).storage.readStart('k', 16);
    expect(bytes).toStrictEqual(new Uint8Array([97, 98, 99]));
  });

  test('no object is null, an empty one (range not satisfiable) is empty, anything else fails', async () => {
    expect(await setup(() => reply(404)).storage.readStart('k', 16)).toBeNull();
    expect(await setup(() => reply(416)).storage.readStart('k', 16)).toStrictEqual(
      new Uint8Array(),
    );
    await expect(setup(() => reply(500)).storage.readStart('k', 16)).rejects.toStrictEqual(
      new Error('storage unavailable'),
    );
  });
});

describe('remove', () => {
  test('deletes with a signed DELETE and is happy with 204, 200 and 404', async () => {
    for (const status of [204, 200, 404]) {
      const { storage, seen } = setup(() => reply(status));
      await storage.remove('u/ana/f1.webp');
      expect(seen).toStrictEqual([
        {
          url: await expected({ method: 'DELETE', path: '/bedian-files/u/ana/f1.webp' }),
          method: 'DELETE',
          headers: undefined,
        },
      ]);
    }
  });

  test('any other answer is a failure', async () => {
    await expect(setup(() => reply(403)).storage.remove('k')).rejects.toStrictEqual(
      new Error('storage unavailable'),
    );
  });
});

describe('removePrefix', () => {
  test('lists the prefix page by page and deletes every key, decoding the XML', async () => {
    const { storage, seen } = setup((url) => {
      if (url.searchParams.get('list-type')) {
        return url.searchParams.get('continuation-token') === 'next page'
          ? reply(200, listXml(['u/ana/c.webp']))
          : reply(200, listXml(['u/ana/a&amp;b.webp', 'u/ana/b.webp'], 'next page'));
      }
      return reply(204);
    });
    await storage.removePrefix('u/ana/');
    expect(seen.map((entry) => [entry.method, new URL(entry.url).pathname])).toStrictEqual([
      ['GET', '/bedian-files'],
      ['DELETE', '/bedian-files/u/ana/a%26b.webp'],
      ['DELETE', '/bedian-files/u/ana/b.webp'],
      ['GET', '/bedian-files'],
      ['DELETE', '/bedian-files/u/ana/c.webp'],
    ]);
    expect(seen[0]?.url).toBe(
      await expected({ path: '/bedian-files', query: { 'list-type': '2', prefix: 'u/ana/' } }),
    );
    expect(seen[3]?.url).toBe(
      await expected({
        path: '/bedian-files',
        query: { 'list-type': '2', prefix: 'u/ana/', 'continuation-token': 'next page' },
      }),
    );
  });

  test('an empty prefix lists once and deletes nothing', async () => {
    const { storage, seen } = setup(() => reply(200, listXml([])));
    await storage.removePrefix('u/ana/');
    expect(seen).toHaveLength(1);
  });

  test('a list that fails, or that says there is more without saying where, is a failure', async () => {
    await expect(setup(() => reply(500)).storage.removePrefix('p')).rejects.toStrictEqual(
      new Error('storage unavailable'),
    );
    const noToken = '<ListBucketResult><IsTruncated>true</IsTruncated></ListBucketResult>';
    const lost = setup(() => reply(200, noToken));
    await expect(lost.storage.removePrefix('p')).rejects.toStrictEqual(
      new Error('storage unavailable'),
    );
    expect(lost.seen).toHaveLength(1);
  });

  test('a service that never stops listing is stopped after a hundred pages', async () => {
    const { storage, seen } = setup(() => reply(200, listXml([], 'again')));
    await expect(storage.removePrefix('p')).rejects.toStrictEqual(new Error('storage unavailable'));
    expect(seen).toHaveLength(100);
  });

  test('a delete that fails stops the purge', async () => {
    const { storage } = setup((url) =>
      url.searchParams.get('list-type') ? reply(200, listXml(['a', 'b'])) : reply(500),
    );
    await expect(storage.removePrefix('p')).rejects.toStrictEqual(new Error('storage unavailable'));
  });
});

describe('probe', () => {
  test('lists one key of the bucket and says all is well', async () => {
    const { storage, seen } = setup(() => reply(200, listXml([])));
    expect(await storage.probe()).toStrictEqual({ ok: true });
    expect(seen[0]?.url).toBe(
      await expected({ path: '/bedian-files', query: { 'list-type': '2', 'max-keys': '1' } }),
    );
    expect(seen[0]?.method).toBe('GET');
  });

  test.each([
    ['InvalidAccessKeyId', 403, 'R2_ACCESS_KEY_ID'],
    ['SignatureDoesNotMatch', 403, 'R2_SECRET_ACCESS_KEY'],
    ['NoSuchBucket', 404, 'R2_BUCKET'],
    ['AccessDenied', 403, 'unknown'],
  ])('the code %s says %s is wrong', async (code, status, problem) => {
    const xml = `<Error><Code>${code}</Code><Message>do not show</Message></Error>`;
    expect(await setup(() => reply(status, xml)).storage.probe()).toStrictEqual({
      ok: false,
      problem,
    });
  });

  test('no answer points at the account, and an answer without a code is unknown', async () => {
    expect(await setup(() => new TypeError('fetch failed')).storage.probe()).toStrictEqual({
      ok: false,
      problem: 'R2_ACCOUNT_ID',
    });
    expect(await setup(() => reply(500)).storage.probe()).toStrictEqual({
      ok: false,
      problem: 'unknown',
    });
  });
});
