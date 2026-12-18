import { describe, expect, test } from 'vitest';
import { createUploadUrlHandler } from '../../../src/server/assets/uploadUrlHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

const NOW = new Date('2026-12-21T10:30:00.000Z');
const NEW_ID = 'b0000000-0000-4000-8000-000000000001';
const DAY = 86_400_000;
const body = { kind: 'image', type: 'image/webp', bytes: 1000, width: 100, height: 50 };

function setup() {
  const store = createFakeAssetStore();
  const storage = createFakeObjectStorage();
  const handle = createUploadUrlHandler({ store, storage, now: () => NOW, newId: () => NEW_ID });
  return { store, storage, handle };
}

describe('an upload request', () => {
  test('reserves a pending row under the key of the person and signs a PUT of five minutes', async () => {
    const { store, storage, handle } = setup();
    const reply = await handle('ana', body);
    expect(reply).toStrictEqual({
      ok: true,
      assetId: NEW_ID,
      url: `https://r2.test/u/ana/${NEW_ID}.webp?put&at=2026-12-21T10:30:00.000Z&s=300`,
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' },
    });
    expect(store.rows).toStrictEqual([
      {
        id: NEW_ID,
        owner_id: 'ana',
        key: `u/ana/${NEW_ID}.webp`,
        kind: 'image',
        bytes: 1000,
        width: 100,
        height: 50,
        status: 'pending',
        created_at: '2026-12-21T10:00:00.000Z',
      },
    ]);
    expect(storage.presigned).toStrictEqual([
      {
        method: 'PUT',
        key: `u/ana/${NEW_ID}.webp`,
        at: NOW.toISOString(),
        seconds: 300,
        extra: { type: 'image/webp', bytes: 1000, cacheControl: 'private, max-age=3600' },
      },
    ]);
  });

  test('a JPEG gets a jpg key and a portrait keeps its kind', async () => {
    const { store, handle } = setup();
    const reply = await handle('ana', {
      ...body,
      kind: 'portrait',
      type: 'image/jpeg',
      bytes: 60_000,
    });
    expect(reply.ok && reply.headers['Content-Type']).toBe('image/jpeg');
    expect(store.rows[0]).toMatchObject({ key: `u/ana/${NEW_ID}.jpg`, kind: 'portrait' });
  });

  test('a key, an owner or a status sent by the caller change nothing', async () => {
    const { store, handle } = setup();
    await handle('ana', {
      ...body,
      key: 'u/ben/x.webp',
      owner_id: 'ben',
      status: 'ready',
      id: 'x',
    });
    expect(store.rows.map((row) => [row.owner_id, row.key, row.status, row.id])).toStrictEqual([
      ['ana', `u/ana/${NEW_ID}.webp`, 'pending', NEW_ID],
    ]);
  });

  test.each([
    ['a body that is not one', null, 'invalid_request'],
    ['a type that is not allowed', { ...body, type: 'image/png' }, 'unsupported_type'],
    ['a file that is too large', { ...body, bytes: 600_001 }, 'too_large'],
  ])('%s is refused without touching anything', async (_name, request, error) => {
    const { store, storage, handle } = setup();
    expect(await handle('ana', request)).toStrictEqual({ ok: false, error });
    expect(store.calls).toStrictEqual([]);
    expect(storage.calls).toStrictEqual([]);
    expect(storage.presigned).toStrictEqual([]);
  });
});

describe('the quota of an upload request', () => {
  test('300 files is the limit: the 300th fits, the 301st does not', async () => {
    const { store, handle } = setup();
    for (let n = 0; n < 299; n += 1) store.seed({ id: `f${n}`, owner_id: 'ana', bytes: 1 });
    expect((await handle('ana', body)).ok).toBe(true);
    expect(await handle('ana', body)).toStrictEqual({ ok: false, error: 'quota_exceeded' });
  });

  test('100 MB is the limit, to the byte', async () => {
    const { store, handle } = setup();
    store.seed({ id: 'big', owner_id: 'ana', bytes: 99_400_000 });
    const full = await handle('ana', { ...body, bytes: 600_000 });
    expect(full.ok).toBe(true);
    const over = await handle('ana', { ...body, bytes: 1 });
    expect(over).toStrictEqual({ ok: false, error: 'quota_exceeded' });
  });

  test('one byte over 100 MB is refused', async () => {
    const { store, storage, handle } = setup();
    store.seed({ id: 'big', owner_id: 'ana', bytes: 99_400_001 });
    expect(await handle('ana', { ...body, bytes: 600_000 })).toStrictEqual({
      ok: false,
      error: 'quota_exceeded',
    });
    expect(storage.presigned).toStrictEqual([]);
  });

  test('is checked before anything is written, for the files and for the bytes', async () => {
    const files = setup();
    for (let n = 0; n < 300; n += 1) files.store.seed({ id: `f${n}`, owner_id: 'ana', bytes: 1 });
    expect(await files.handle('ana', body)).toStrictEqual({ ok: false, error: 'quota_exceeded' });
    const bytes = setup();
    bytes.store.seed({ id: 'big', owner_id: 'ana', bytes: 99_400_001 });
    expect(await bytes.handle('ana', { ...body, bytes: 600_000 })).toStrictEqual({
      ok: false,
      error: 'quota_exceeded',
    });
    expect(
      [...files.store.calls, ...bytes.store.calls].filter((c) => c.startsWith('insert:')),
    ).toStrictEqual([]);
  });

  test('what someone else stores does not count', async () => {
    const { store, handle } = setup();
    for (let n = 0; n < 300; n += 1) store.seed({ id: `f${n}`, owner_id: 'ben', bytes: 1 });
    expect((await handle('ana', body)).ok).toBe(true);
  });

  test('a quota the database refuses after the check is the same refusal, and nothing is signed', async () => {
    const { store, storage, handle } = setup();
    store.failNextInsert = { ok: false, error: 'quota' };
    expect(await handle('ana', body)).toStrictEqual({ ok: false, error: 'quota_exceeded' });
    expect(storage.presigned).toStrictEqual([]);
  });

  test('a database that cannot store the row is unavailable', async () => {
    const { store, storage, handle } = setup();
    store.failNextInsert = { ok: false, error: 'unavailable' };
    expect(await handle('ana', body)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(storage.presigned).toStrictEqual([]);
  });
});

describe('the uploads nobody confirmed', () => {
  const hourAgo = (extraMs: number) => new Date(NOW.getTime() - 3_600_000 - extraMs).toISOString();

  test('those older than an hour are deleted, object first and then row, before the quota is counted', async () => {
    const { store, storage, handle } = setup();
    for (let n = 0; n < 299; n += 1) store.seed({ id: `f${n}`, owner_id: 'ana', bytes: 1 });
    const stale = store.seed({
      id: 'old',
      owner_id: 'ana',
      status: 'pending',
      created_at: hourAgo(1),
    });
    storage.put(stale.key, new Uint8Array(3), 'image/webp');
    expect((await handle('ana', body)).ok).toBe(true);
    expect(storage.calls).toStrictEqual([`delete:${stale.key}`]);
    expect(store.calls).toStrictEqual([
      `stale:${new Date(NOW.getTime() - 3_600_000).toISOString()}`,
      'remove:old',
      `unused:${new Date(NOW.getTime() - DAY).toISOString()}`,
      `insert:${NEW_ID}`,
    ]);
    expect(store.rows.some((row) => row.id === 'old')).toBe(false);
  });

  test('one of exactly an hour is kept, and so is one that was confirmed', async () => {
    const { store, storage, handle } = setup();
    store.seed({ id: 'exact', owner_id: 'ana', status: 'pending', created_at: hourAgo(0) });
    store.seed({ id: 'ready', owner_id: 'ana', status: 'ready', created_at: hourAgo(99_999) });
    await handle('ana', body);
    expect(store.rows.map((row) => row.id)).toStrictEqual(['exact', 'ready', NEW_ID]);
    expect(storage.calls).toStrictEqual([]);
  });

  test('those of other people are left for their own next request', async () => {
    const { store, storage, handle } = setup();
    store.seed({ id: 'theirs', owner_id: 'ben', status: 'pending', created_at: hourAgo(1) });
    await handle('ana', body);
    expect(store.rows.some((row) => row.id === 'theirs')).toBe(true);
    expect(storage.calls).toStrictEqual([]);
  });

  test('a request that is refused cleans nothing', async () => {
    const { store, handle } = setup();
    store.seed({ id: 'old', owner_id: 'ana', status: 'pending', created_at: hourAgo(1) });
    await handle('ana', { ...body, bytes: 0 });
    expect(store.rows).toHaveLength(1);
  });
});

describe('the files nobody uses', () => {
  const daysAgo = (extraMs: number) => new Date(NOW.getTime() - DAY - extraMs).toISOString();

  test('a confirmed file that nothing uses and is over a day old is deleted, object first and then row, before the quota is counted', async () => {
    const { store, storage, handle } = setup();
    for (let n = 0; n < 299; n += 1) store.seed({ id: `f${n}`, owner_id: 'ana', bytes: 1 });
    const old = store.seed({ id: 'old', owner_id: 'ana', created_at: daysAgo(1) });
    storage.put(old.key, new Uint8Array(3), 'image/webp');
    expect((await handle('ana', body)).ok).toBe(true);
    expect(storage.calls).toStrictEqual([`delete:${old.key}`]);
    expect(store.calls).toStrictEqual([
      `stale:${new Date(NOW.getTime() - 3_600_000).toISOString()}`,
      `unused:${new Date(NOW.getTime() - DAY).toISOString()}`,
      'remove:old',
      `insert:${NEW_ID}`,
    ]);
    expect(store.rows.some((row) => row.id === 'old')).toBe(false);
  });

  test('one of exactly a day, one that something uses and one of someone else are kept', async () => {
    const { store, storage, handle } = setup();
    store.seed({ id: 'exact', owner_id: 'ana', created_at: daysAgo(0) });
    store.seed({ id: 'used', owner_id: 'ana', created_at: daysAgo(99_999) });
    store.used.add('used');
    store.seed({ id: 'theirs', owner_id: 'ben', created_at: daysAgo(99_999) });
    await handle('ana', body);
    expect(store.rows.map((row) => row.id)).toStrictEqual(['exact', 'used', 'theirs', NEW_ID]);
    expect(storage.calls).toStrictEqual([]);
  });

  test('a request that is refused forgets nothing', async () => {
    const { store, handle } = setup();
    store.seed({ id: 'old', owner_id: 'ana', created_at: daysAgo(1) });
    await handle('ana', { ...body, bytes: 0 });
    expect(store.rows).toHaveLength(1);
  });
});
