// Generated from src/infrastructure/r2/r2ObjectStorage.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { R2Env } from '../../server/assets/env.ts';
import type { ObjectStorage } from '../../server/assets/ports.ts';
import { diagnoseProbe } from '../../server/assets/probe.ts';
import { presignUrl } from '../../server/assets/s3Presign.ts';

export type Fetch = (
  url: string,
  init?: { method?: string; headers?: Record<string, string> },
) => Promise<Response>;

/** How long the URLs the function signs for itself stay valid. */
const OWN_REQUEST_SECONDS = 60;
const MAX_LIST_PAGES = 100;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const unescapeXml = (text: string): string =>
  text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ENTITIES[name] as string);

const tagValues = (xml: string, tag: string): string[] =>
  [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map((match) =>
    unescapeXml(match[1] as string),
  );

/**
 * A private R2 bucket, spoken to over its S3 API with URLs signed per request. Errors say that
 * the storage failed and never what the service answered: that may carry names and addresses.
 */
export function createR2ObjectStorage(env: R2Env, fetchUrl: Fetch, now: () => Date): ObjectStorage {
  const endpoint = `https://${env.accountId}.eu.r2.cloudflarestorage.com`;
  const credentials = { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey };
  const sign = (
    method: 'GET' | 'PUT' | 'HEAD' | 'DELETE',
    path: string,
    at: Date,
    expiresInSeconds: number,
    extra: { query?: Record<string, string>; headers?: Record<string, string> } = {},
  ) =>
    presignUrl({
      method,
      endpoint,
      path,
      ...extra,
      expiresInSeconds,
      at,
      region: 'auto',
      service: 's3',
      credentials,
    });
  const objectPath = (key: string) => `/${env.bucket}/${key}`;
  const own = (method: 'GET' | 'HEAD' | 'DELETE', path: string, query?: Record<string, string>) =>
    sign(method, path, now(), OWN_REQUEST_SECONDS, query ? { query } : {});
  const unavailable = () => new Error('storage unavailable');

  async function listPage(prefix: string, token: string | null) {
    const query: Record<string, string> = { 'list-type': '2', prefix };
    if (token) query['continuation-token'] = token;
    const response = await fetchUrl(await own('GET', `/${env.bucket}`, query), { method: 'GET' });
    if (!response.ok) throw unavailable();
    const xml = await response.text();
    return {
      keys: tagValues(xml, 'Key'),
      truncated: tagValues(xml, 'IsTruncated')[0] === 'true',
      next: tagValues(xml, 'NextContinuationToken')[0] ?? null,
    };
  }

  const remove = async (key: string): Promise<void> => {
    const response = await fetchUrl(await own('DELETE', objectPath(key)), { method: 'DELETE' });
    if (!response.ok && response.status !== 404) throw unavailable();
  };

  return {
    presignPut: (key, terms, expiresInSeconds, at) =>
      sign('PUT', objectPath(key), at, expiresInSeconds, {
        headers: {
          'Content-Type': terms.type,
          'Content-Length': String(terms.bytes),
          'Cache-Control': terms.cacheControl,
        },
      }),

    presignGet: (key, signedAt, expiresInSeconds) =>
      sign('GET', objectPath(key), signedAt, expiresInSeconds),

    async head(key) {
      const response = await fetchUrl(await own('HEAD', objectPath(key)), { method: 'HEAD' });
      if (response.status === 404) return null;
      if (!response.ok) throw unavailable();
      return {
        bytes: Number(response.headers.get('Content-Length')),
        type: response.headers.get('Content-Type') ?? '',
      };
    },

    async readStart(key, length) {
      const response = await fetchUrl(await own('GET', objectPath(key)), {
        method: 'GET',
        headers: { Range: `bytes=0-${length - 1}` },
      });
      if (response.status === 404) return null;
      if (response.status === 416) return new Uint8Array();
      if (!response.ok) throw unavailable();
      return new Uint8Array(await response.arrayBuffer()).subarray(0, length);
    },

    remove,

    async removePrefix(prefix) {
      let token: string | null = null;
      for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
        const { keys, next, truncated } = await listPage(prefix, token);
        for (const key of keys) await remove(key);
        if (!truncated) return;
        if (!next) throw unavailable();
        token = next;
      }
      throw unavailable();
    },

    async probe() {
      let response: Response;
      try {
        response = await fetchUrl(
          await own('GET', `/${env.bucket}`, { 'list-type': '2', 'max-keys': '1' }),
          {
            method: 'GET',
          },
        );
      } catch {
        return diagnoseProbe(null, null);
      }
      const code = response.ok ? null : (tagValues(await response.text(), 'Code')[0] ?? null);
      return diagnoseProbe(response.status, code);
    },
  };
}
