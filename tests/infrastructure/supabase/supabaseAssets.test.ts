import { describe, expect, test } from 'vitest';
import {
  createSupabaseAssets,
  type SupabaseAssetsApi,
} from '../../../src/infrastructure/supabase/supabaseAssets';

type Reply = { data?: unknown; error?: unknown } | { throws: unknown };

function fakeApi(invoke: Reply, rpc: Reply = { data: [] }) {
  const calls: unknown[] = [];
  const settle = async (reply: Reply) => {
    if ('throws' in reply) throw reply.throws;
    return { data: reply.data ?? null, error: reply.error ?? null };
  };
  const api: SupabaseAssetsApi = {
    functions: {
      invoke(name, options) {
        calls.push({ name, options });
        return settle(invoke);
      },
    },
    rpc(fn) {
      calls.push({ rpc: fn });
      return settle(rpc);
    },
  };
  return { api, calls };
}

const httpError = (body: unknown) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => body },
});

const upload = {
  kind: 'image' as const,
  type: 'image/webp' as const,
  bytes: 10,
  width: 4,
  height: 3,
};
const stored = { id: 'f1', kind: 'image', bytes: 10, width: 4, height: 3 };
const ticket = {
  assetId: 'f1',
  url: 'https://r2/x',
  headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' },
};

describe('requestUpload', () => {
  test('calls assets/upload-url with the five fields and nothing else, and reads the ticket', async () => {
    const { api, calls } = fakeApi({ data: ticket });
    const reply = await createSupabaseAssets(api).requestUpload({
      ...upload,
      key: 'u/ben/x.webp',
      ownerId: 'ben',
    } as never);
    expect(reply).toStrictEqual({ ok: true, value: ticket });
    expect(calls).toStrictEqual([{ name: 'assets/upload-url', options: { body: upload } }]);
  });

  test.each([
    'invalid_request',
    'unsupported_type',
    'too_large',
    'quota_exceeded',
    'not_found',
    'not_uploaded',
    'rejected',
  ])('maps the code %s the function answers with', async (code) => {
    const { api } = fakeApi({ error: httpError({ error: code }) });
    expect(await createSupabaseAssets(api).requestUpload(upload)).toStrictEqual({
      ok: false,
      error: code,
    });
  });

  test('is unknown for a code it does not know, or an answer that is not a ticket', async () => {
    const unknown = { ok: false, error: 'unknown' };
    const refused = fakeApi({ error: httpError({ error: 'payload_too_large' }) });
    expect(await createSupabaseAssets(refused.api).requestUpload(upload)).toStrictEqual(unknown);
    for (const data of [
      { ...ticket, extra: 1 },
      { assetId: 'f1' },
      null,
      'ok',
      { ...ticket, url: 5 },
    ]) {
      expect(await createSupabaseAssets(fakeApi({ data }).api).requestUpload(upload)).toStrictEqual(
        unknown,
      );
    }
  });

  test('is a network error when there is no connection, returned or thrown', async () => {
    const network = { ok: false, error: 'network' };
    const returned = fakeApi({ error: { name: 'FunctionsFetchError' } });
    expect(await createSupabaseAssets(returned.api).requestUpload(upload)).toStrictEqual(network);
    const thrown = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseAssets(thrown.api).requestUpload(upload)).toStrictEqual(network);
  });
});

describe('confirmUpload', () => {
  test('calls assets/confirm-upload with the id and reads the asset', async () => {
    const { api, calls } = fakeApi({ data: { asset: stored } });
    expect(await createSupabaseAssets(api).confirmUpload('f1')).toStrictEqual({
      ok: true,
      value: stored,
    });
    expect(calls).toStrictEqual([
      { name: 'assets/confirm-upload', options: { body: { assetId: 'f1' } } },
    ]);
  });

  test('maps a rejection and is unknown for an answer that is not an asset', async () => {
    const rejected = fakeApi({ error: httpError({ error: 'rejected' }) });
    expect(await createSupabaseAssets(rejected.api).confirmUpload('f1')).toStrictEqual({
      ok: false,
      error: 'rejected',
    });
    for (const data of [{ asset: { ...stored, kind: 'video' } }, stored, { asset: { id: 'f1' } }]) {
      expect(await createSupabaseAssets(fakeApi({ data }).api).confirmUpload('f1')).toStrictEqual({
        ok: false,
        error: 'unknown',
      });
    }
  });
});

describe('signUrls', () => {
  test('calls assets/sign with a copy of the ids and reads the urls', async () => {
    const data = { urls: { f1: 'https://r2/y' }, expiresAt: '2026-12-21T12:00:00.000Z' };
    const { api, calls } = fakeApi({ data });
    expect(await createSupabaseAssets(api).signUrls(['f1', 'f2'])).toStrictEqual({
      ok: true,
      value: data,
    });
    expect(calls).toStrictEqual([
      { name: 'assets/sign', options: { body: { assetIds: ['f1', 'f2'] } } },
    ]);
  });

  test('is unknown for urls that are not text', async () => {
    const { api } = fakeApi({ data: { urls: { f1: 5 }, expiresAt: 'x' } });
    expect(await createSupabaseAssets(api).signUrls(['f1'])).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });
});

describe('purgeMine', () => {
  test('calls assets/purge with an empty body and answers nothing', async () => {
    const { api, calls } = fakeApi({ data: { ok: true } });
    expect(await createSupabaseAssets(api).purgeMine()).toStrictEqual({ ok: true, value: null });
    expect(calls).toStrictEqual([{ name: 'assets/purge', options: { body: {} } }]);
  });

  test('is unknown for any other answer and a network error without connection', async () => {
    expect(await createSupabaseAssets(fakeApi({ data: {} }).api).purgeMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
    const thrown = fakeApi({ throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseAssets(thrown.api).purgeMine()).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});

describe('exportMine', () => {
  const row = { ...stored, status: 'ready', created_at: '2026-12-21T10:00:00+00:00' };

  test('reads every row of export_assets', async () => {
    const { api, calls } = fakeApi(
      {},
      { data: [row, { ...row, id: 'f2', status: 'pending', kind: 'portrait' }] },
    );
    const reply = await createSupabaseAssets(api).exportMine();
    expect(reply).toStrictEqual({
      ok: true,
      value: [
        { ...stored, status: 'ready', createdAt: '2026-12-21T10:00:00+00:00' },
        {
          ...stored,
          id: 'f2',
          kind: 'portrait',
          status: 'pending',
          createdAt: '2026-12-21T10:00:00+00:00',
        },
      ],
    });
    expect(calls).toStrictEqual([{ rpc: 'export_assets' }]);
  });

  test('is an empty list when there are none', async () => {
    expect(await createSupabaseAssets(fakeApi({}, { data: [] }).api).exportMine()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test.each([
    ['one row that cannot be read', { data: [row, { ...row, status: 'gone' }] }],
    ['a row with an extra column', { data: [{ ...row, key: 'u/a/b.webp' }] }],
    ['not a list', { data: { rows: [] } }],
    ['nothing', { data: null }],
    ['an error', { error: { code: '42501' } }],
    ['an error that comes with rows', { data: [], error: { code: '42501' } }],
  ])('is unknown with %s', async (_name, rpc) => {
    expect(await createSupabaseAssets(fakeApi({}, rpc).api).exportMine()).toStrictEqual({
      ok: false,
      error: 'unknown',
    });
  });

  test('is a network error when the call fails to connect', async () => {
    const { api } = fakeApi({}, { throws: new TypeError('Failed to fetch') });
    expect(await createSupabaseAssets(api).exportMine()).toStrictEqual({
      ok: false,
      error: 'network',
    });
  });
});
