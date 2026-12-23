import { describe, expect, test } from 'vitest';
import { createConfirmUploadHandler } from '../../../src/server/assets/confirmUploadHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

const ID = 'b0000000-0000-4000-8000-000000000001';
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 9, 9, 9, 9,
]);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function setup(extension: 'webp' | 'jpg' = 'webp', bytes = WEBP.length) {
  const store = createFakeAssetStore();
  const storage = createFakeObjectStorage();
  const row = store.seed({
    id: ID,
    owner_id: 'ana',
    key: `u/ana/${ID}.${extension}`,
    status: 'pending',
    bytes,
    width: 100,
    height: 50,
  });
  const handle = createConfirmUploadHandler({ store, storage });
  return { store, storage, row, handle };
}

describe('confirming an upload', () => {
  test('a WebP of the announced size and type becomes ready', async () => {
    const { store, storage, row, handle } = setup();
    storage.put(row.key, WEBP, 'image/webp');
    expect(await handle('ana', { assetId: ID })).toStrictEqual({
      ok: true,
      asset: { id: ID, kind: 'image', bytes: WEBP.length, width: 100, height: 50 },
    });
    expect(store.rows[0]?.status).toBe('ready');
    expect(storage.calls).toStrictEqual([`head:${row.key}`, `read:${row.key}:16`]);
  });

  test('asking again for a file that is ready is the same answer and reads nothing', async () => {
    const { store, storage, row, handle } = setup();
    storage.put(row.key, WEBP, 'image/webp');
    const first = await handle('ana', { assetId: ID });
    storage.calls.length = 0;
    expect(await handle('ana', { assetId: ID })).toStrictEqual(first);
    expect(storage.calls).toStrictEqual([]);
    expect(store.calls).toStrictEqual([`ready:${ID}`]);
  });

  test('a body without an id is invalid', async () => {
    const { handle } = setup();
    expect(await handle('ana', {})).toStrictEqual({ ok: false, error: 'invalid_request' });
  });

  test('a file that does not exist, or is someone else’s, is not found and nothing is deleted', async () => {
    const { store, storage, row, handle } = setup();
    storage.put(row.key, WEBP, 'image/webp');
    expect(await handle('ben', { assetId: ID })).toStrictEqual({ ok: false, error: 'not_found' });
    expect(await handle('ana', { assetId: 'b0000000-0000-4000-8000-000000000002' })).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    expect(store.rows).toHaveLength(1);
    expect(storage.objects.has(row.key)).toBe(true);
    expect(storage.calls).toStrictEqual([]);
  });

  test('a key sent in the body is never looked at', async () => {
    const { store, storage, row, handle } = setup();
    storage.put(row.key, WEBP, 'image/webp');
    storage.put('u/ben/other.webp', WEBP, 'image/webp');
    await handle('ana', { assetId: ID, key: 'u/ben/other.webp' });
    expect(storage.calls).toStrictEqual([`head:${row.key}`, `read:${row.key}:16`]);
    expect(store.rows[0]?.status).toBe('ready');
  });

  test('nothing uploaded yet is not uploaded, and the row waits', async () => {
    const { store, storage, handle } = setup();
    expect(await handle('ana', { assetId: ID })).toStrictEqual({
      ok: false,
      error: 'not_uploaded',
    });
    expect(store.rows[0]?.status).toBe('pending');
    expect(storage.calls).toHaveLength(1);
  });
});

describe('an upload that is not what it said', () => {
  const rejected = { ok: false, error: 'rejected' };

  async function expectDeleted(
    object: { bytes: Uint8Array; type: string },
    setupArgs: Parameters<typeof setup> = [],
  ) {
    const { store, storage, row, handle } = setup(...setupArgs);
    storage.put(row.key, object.bytes, object.type);
    expect(await handle('ana', { assetId: ID })).toStrictEqual(rejected);
    expect(store.rows).toStrictEqual([]);
    expect(storage.objects.has(row.key)).toBe(false);
    expect(storage.calls).toContain(`delete:${row.key}`);
    return { storage };
  }

  test('a size that is not the announced one is deleted, bigger or smaller, without reading it', async () => {
    const bigger = await expectDeleted({ bytes: new Uint8Array([...WEBP, 0]), type: 'image/webp' });
    expect(bigger.storage.calls.some((call) => call.startsWith('read:'))).toBe(false);
    await expectDeleted({ bytes: WEBP.subarray(0, WEBP.length - 1), type: 'image/webp' });
  });

  test('a type that is not the announced one is deleted', async () => {
    await expectDeleted({ bytes: WEBP, type: 'image/png' });
    await expectDeleted({ bytes: WEBP, type: 'image/jpeg' });
    await expectDeleted({ bytes: WEBP, type: '' });
  });

  test('a PNG, a script or an empty file with the right size and type is deleted', async () => {
    await expectDeleted({ bytes: PNG, type: 'image/webp' }, ['webp', PNG.length]);
    const text = new TextEncoder().encode('<script>alert(1)</script>');
    await expectDeleted({ bytes: text, type: 'image/webp' }, ['webp', text.length]);
    await expectDeleted({ bytes: new Uint8Array(), type: 'image/webp' }, ['webp', 0]);
  });

  test('an object that vanished between the two requests is deleted', async () => {
    const { store, storage, row, handle } = setup();
    storage.put(row.key, WEBP, 'image/webp');
    const head = storage.head;
    storage.head = async (key) => {
      const found = await head(key);
      storage.objects.delete(key);
      return found;
    };
    expect(await handle('ana', { assetId: ID })).toStrictEqual(rejected);
    expect(store.rows).toStrictEqual([]);
  });
});
