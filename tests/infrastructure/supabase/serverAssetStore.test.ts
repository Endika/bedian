import { describe, expect, test } from 'vitest';
import {
  createServerAssetStore,
  type ServerAssetsApi,
} from '../../../src/infrastructure/supabase/serverAssetStore';

type Reply = { data?: unknown; error?: { code?: string } | null };

function fakeApi(replies: Record<string, Reply> = {}) {
  const calls: unknown[][] = [];
  const answer = (name: string) => Promise.resolve({ data: null, error: null, ...replies[name] });
  /** A promise that is also the next link of the query builder: every link is logged in `entry`. */
  const chain = (name: string, entry: unknown[]): never => {
    const link =
      (method: string) =>
      (...args: unknown[]) => {
        entry.push([method, ...args]);
        return chain(name, entry);
      };
    return Object.assign(answer(name), {
      eq: link('eq'),
      lt: link('lt'),
      maybeSingle: () => answer(name),
    }) as never;
  };
  const api = {
    from(table: string) {
      const start = (name: string, ...rest: unknown[]) => {
        const entry: unknown[] = [name, ['table', table], ...rest];
        calls.push(entry);
        return chain(name, entry);
      };
      return {
        select: (columns: string) => start(`select ${columns}`),
        insert: (row: unknown) => {
          calls.push(['insert', row]);
          return answer('insert');
        },
        update: (values: unknown) => start('update', ['values', values]),
        delete: () => start('delete'),
      };
    },
    rpc(fn: string, args: unknown) {
      calls.push(['rpc', fn, args]);
      return answer('rpc');
    },
  } as unknown as ServerAssetsApi;
  return { api, calls };
}

const ROW = {
  id: 'f1',
  key: 'u/ana/f1.webp',
  kind: 'image' as const,
  bytes: 10,
  width: 1,
  height: 2,
};

const NEW = { ...ROW, owner_id: 'ana' };

describe('the store of assets', () => {
  test('usage counts the files and adds the bytes of the owner', async () => {
    const { api, calls } = fakeApi({ 'select bytes': { data: [{ bytes: 5 }, { bytes: 7 }] } });
    expect(await createServerAssetStore(api).usage('ana')).toStrictEqual({ files: 2, bytes: 12 });
    expect(calls).toStrictEqual([['select bytes', ['table', 'assets'], ['eq', 'owner_id', 'ana']]]);
  });

  test('usage of a person with nothing is zero, and a failure throws without details', async () => {
    expect(await createServerAssetStore(fakeApi().api).usage('ana')).toStrictEqual({
      files: 0,
      bytes: 0,
    });
    const failing = fakeApi({ 'select bytes': { error: { code: 'XX000' } } });
    await expect(createServerAssetStore(failing.api).usage('ana')).rejects.toStrictEqual(
      new Error('assets usage failed'),
    );
  });

  test('insertPending stores the row and maps the limit error of the database to quota', async () => {
    const { api, calls } = fakeApi();
    expect(await createServerAssetStore(api).insertPending(NEW)).toStrictEqual({ ok: true });
    expect(calls).toStrictEqual([['insert', NEW]]);
    for (const [code, error] of [
      ['54000', 'quota'],
      ['23505', 'unavailable'],
      [undefined, 'unavailable'],
    ] as const) {
      const failing = fakeApi({ insert: { error: code ? { code } : {} } });
      expect(await createServerAssetStore(failing.api).insertPending(NEW)).toStrictEqual({
        ok: false,
        error,
      });
    }
  });

  test('findOwned asks for the row by owner and id', async () => {
    const { api, calls } = fakeApi({
      'select id, key, kind, bytes, width, height, status': { data: ROW },
    });
    expect(await createServerAssetStore(api).findOwned('ana', 'f1')).toStrictEqual(ROW);
    expect(calls).toStrictEqual([
      [
        'select id, key, kind, bytes, width, height, status',
        ['table', 'assets'],
        ['eq', 'owner_id', 'ana'],
        ['eq', 'id', 'f1'],
      ],
    ]);
    const failing = fakeApi({
      'select id, key, kind, bytes, width, height, status': { error: {} },
    });
    await expect(createServerAssetStore(failing.api).findOwned('a', 'b')).rejects.toStrictEqual(
      new Error('assets lookup failed'),
    );
  });

  test('markReady and remove write what they say and throw without details', async () => {
    const { api, calls } = fakeApi();
    const store = createServerAssetStore(api);
    await store.markReady('f1');
    await store.remove('f1');
    expect(calls).toStrictEqual([
      ['update', ['table', 'assets'], ['values', { status: 'ready' }], ['eq', 'id', 'f1']],
      ['delete', ['table', 'assets'], ['eq', 'id', 'f1']],
    ]);
    const failing = createServerAssetStore(
      fakeApi({ update: { error: {} }, delete: { error: {} } }).api,
    );
    await expect(failing.markReady('f1')).rejects.toStrictEqual(new Error('assets update failed'));
    await expect(failing.remove('f1')).rejects.toStrictEqual(new Error('assets delete failed'));
  });

  test('deleteAccount asks the database to delete that person and throws without details', async () => {
    const { api, calls } = fakeApi();
    await createServerAssetStore(api).deleteAccount('ana');
    expect(calls).toStrictEqual([['rpc', 'delete_account_of', { p_user: 'ana' }]]);
    await expect(
      createServerAssetStore(fakeApi({ rpc: { error: { code: 'x' } } }).api).deleteAccount('ana'),
    ).rejects.toStrictEqual(new Error('assets account deletion failed'));
  });

  test('stalePending asks for the pending rows of the owner before the moment', async () => {
    const { api, calls } = fakeApi({ 'select id, key': { data: [ROW] } });
    const before = new Date('2026-12-21T09:30:00.000Z');
    expect(await createServerAssetStore(api).stalePending('ana', before)).toStrictEqual([ROW]);
    expect(calls).toStrictEqual([
      [
        'select id, key',
        ['table', 'assets'],
        ['eq', 'owner_id', 'ana'],
        ['eq', 'status', 'pending'],
        ['lt', 'created_at', '2026-12-21T09:30:00.000Z'],
      ],
    ]);
    expect(await createServerAssetStore(fakeApi().api).stalePending('ana', before)).toStrictEqual(
      [],
    );
    const failing = fakeApi({ 'select id, key': { error: {} } });
    await expect(
      createServerAssetStore(failing.api).stalePending('a', before),
    ).rejects.toStrictEqual(new Error('assets cleanup lookup failed'));
  });

  test('visible calls the function of the database with the person and the ids', async () => {
    const { api, calls } = fakeApi({ rpc: { data: [{ id: 'f1', key: 'k' }] } });
    expect(await createServerAssetStore(api).visible('ana', ['f1', 'f2'])).toStrictEqual([
      { id: 'f1', key: 'k' },
    ]);
    expect(calls).toStrictEqual([
      ['rpc', 'assets_visible', { p_user: 'ana', p_ids: ['f1', 'f2'] }],
    ]);
    expect(await createServerAssetStore(fakeApi().api).visible('ana', ['f1'])).toStrictEqual([]);
    const failing = fakeApi({ rpc: { error: {} } });
    await expect(createServerAssetStore(failing.api).visible('a', ['b'])).rejects.toStrictEqual(
      new Error('assets visibility lookup failed'),
    );
  });

  test('unusedAmong calls the function of the database with the owner and the ids', async () => {
    const { api, calls } = fakeApi({ rpc: { data: [{ id: 'f1', key: 'k' }] } });
    expect(await createServerAssetStore(api).unusedAmong('ana', ['f1', 'f2'])).toStrictEqual([
      { id: 'f1', key: 'k' },
    ]);
    expect(calls).toStrictEqual([
      ['rpc', 'assets_unused_among', { p_owner: 'ana', p_ids: ['f1', 'f2'] }],
    ]);
    expect(await createServerAssetStore(fakeApi().api).unusedAmong('ana', ['f1'])).toStrictEqual(
      [],
    );
    const failing = fakeApi({ rpc: { error: {} } });
    await expect(
      createServerAssetStore(failing.api).unusedAmong('a', ['f1']),
    ).rejects.toStrictEqual(new Error('assets unused lookup failed'));
  });

  test('unused calls the function of the database with the owner and the moment', async () => {
    const { api, calls } = fakeApi({ rpc: { data: [{ id: 'f1', key: 'k' }] } });
    const before = new Date('2026-12-20T09:30:00.000Z');
    expect(await createServerAssetStore(api).unused('ana', before)).toStrictEqual([
      { id: 'f1', key: 'k' },
    ]);
    expect(calls).toStrictEqual([
      ['rpc', 'assets_unused', { p_owner: 'ana', p_before: '2026-12-20T09:30:00.000Z' }],
    ]);
    expect(await createServerAssetStore(fakeApi().api).unused('ana', before)).toStrictEqual([]);
    const failing = fakeApi({ rpc: { error: {} } });
    await expect(createServerAssetStore(failing.api).unused('a', before)).rejects.toStrictEqual(
      new Error('assets unused lookup failed'),
    );
  });
});
