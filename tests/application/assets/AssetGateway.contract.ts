import { describe, expect, test } from 'vitest';
import type { AssetGateway } from '../../../src/application/assets/AssetGateway';

export type AssetsFactory = () => {
  as(userId: string): AssetGateway;
  /** Puts the file in the bucket as if the browser had sent it with the `PUT`. */
  upload(userId: string, assetId: string, bytes: Uint8Array, type: string): void;
};

const ANA = 'ana';
const BEN = 'ben';

const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 1, 2, 3,
]);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1, 2, 3,
]);

const request = (extra: object = {}) => ({
  kind: 'image' as const,
  type: 'image/webp' as const,
  bytes: WEBP.length,
  width: 100,
  height: 50,
  ...extra,
});

/** What every `AssetGateway` must do, whether the server is the fake or a real function. */
export function describeAssetGateway(name: string, makeStore: AssetsFactory): void {
  describe(`${name} as asset gateway`, () => {
    async function stored(store: ReturnType<AssetsFactory>, userId = ANA) {
      const gateway = store.as(userId);
      const ticket = await gateway.requestUpload(request());
      if (!ticket.ok) throw new Error('no ticket');
      store.upload(userId, ticket.value.assetId, WEBP, 'image/webp');
      const confirmed = await gateway.confirmUpload(ticket.value.assetId);
      if (!confirmed.ok) throw new Error('not confirmed');
      return confirmed.value.id;
    }

    test('a ticket says where to upload and with which headers', async () => {
      const reply = await makeStore().as(ANA).requestUpload(request());
      expect(reply.ok).toBe(true);
      if (!reply.ok) return;
      expect(reply.value.url).toMatch(/^https:\/\//);
      expect(reply.value.headers).toStrictEqual({
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=3600',
      });
    });

    test('what was uploaded as announced is confirmed and then readable', async () => {
      const store = makeStore();
      const id = await stored(store);
      const signed = await store.as(ANA).signUrls([id]);
      expect(signed.ok && Object.keys(signed.value.urls)).toStrictEqual([id]);
      expect(signed.ok && signed.value.expiresAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    test('a file that is not an image, whatever it was announced as, is rejected and never readable', async () => {
      const store = makeStore();
      const gateway = store.as(ANA);
      const ticket = await gateway.requestUpload(request({ bytes: PNG.length }));
      if (!ticket.ok) throw new Error('no ticket');
      store.upload(ANA, ticket.value.assetId, PNG, 'image/webp');
      expect(await gateway.confirmUpload(ticket.value.assetId)).toStrictEqual({
        ok: false,
        error: 'rejected',
      });
      const signed = await gateway.signUrls([ticket.value.assetId]);
      expect(signed.ok && signed.value.urls).toStrictEqual({});
      expect(await gateway.exportMine()).toStrictEqual({ ok: true, value: [] });
    });

    test('a file of another size than announced is rejected', async () => {
      const store = makeStore();
      const gateway = store.as(ANA);
      const ticket = await gateway.requestUpload(request({ bytes: WEBP.length - 1 }));
      if (!ticket.ok) throw new Error('no ticket');
      store.upload(ANA, ticket.value.assetId, WEBP, 'image/webp');
      expect(await gateway.confirmUpload(ticket.value.assetId)).toStrictEqual({
        ok: false,
        error: 'rejected',
      });
    });

    test('confirming before the upload says so and can be tried again', async () => {
      const store = makeStore();
      const gateway = store.as(ANA);
      const ticket = await gateway.requestUpload(request());
      if (!ticket.ok) throw new Error('no ticket');
      expect(await gateway.confirmUpload(ticket.value.assetId)).toStrictEqual({
        ok: false,
        error: 'not_uploaded',
      });
      store.upload(ANA, ticket.value.assetId, WEBP, 'image/webp');
      expect((await gateway.confirmUpload(ticket.value.assetId)).ok).toBe(true);
    });

    test('nobody can confirm, read or even learn about the file of someone else', async () => {
      const store = makeStore();
      const id = await stored(store);
      expect(await store.as(BEN).confirmUpload(id)).toStrictEqual({
        ok: false,
        error: 'not_found',
      });
      const signed = await store.as(BEN).signUrls([id]);
      expect(signed.ok && signed.value.urls).toStrictEqual({});
      expect(await store.as(BEN).exportMine()).toStrictEqual({ ok: true, value: [] });
    });

    test('refuses what the server does not accept', async () => {
      const gateway = makeStore().as(ANA);
      expect(await gateway.requestUpload(request({ type: 'image/png' }))).toStrictEqual({
        ok: false,
        error: 'unsupported_type',
      });
      expect(await gateway.requestUpload(request({ bytes: 600_001 }))).toStrictEqual({
        ok: false,
        error: 'too_large',
      });
      expect(
        await gateway.requestUpload(request({ kind: 'portrait', bytes: 60_001 })),
      ).toStrictEqual({
        ok: false,
        error: 'too_large',
      });
      expect(await gateway.requestUpload(request({ bytes: 0 }))).toStrictEqual({
        ok: false,
        error: 'invalid_request',
      });
    });

    test('stops at 300 files', async () => {
      const gateway = makeStore().as(ANA);
      for (let n = 0; n < 300; n += 1) {
        expect((await gateway.requestUpload(request({ bytes: 10 }))).ok).toBe(true);
      }
      expect(await gateway.requestUpload(request({ bytes: 10 }))).toStrictEqual({
        ok: false,
        error: 'quota_exceeded',
      });
    });

    test('what the person says they dropped is forgotten at once, and only what is theirs', async () => {
      const store = makeStore();
      const mine = await stored(store);
      const theirs = await stored(store, BEN);
      expect(await store.as(ANA).tidy([mine, theirs])).toStrictEqual({ ok: true, value: null });
      const signed = await store.as(ANA).signUrls([mine]);
      expect(signed.ok && signed.value.urls).toStrictEqual({});
      const kept = await store.as(BEN).signUrls([theirs]);
      expect(kept.ok && Object.keys(kept.value.urls)).toStrictEqual([theirs]);
    });

    test('tidying names at least one file, each an id', async () => {
      const gateway = makeStore().as(ANA);
      expect(await gateway.tidy([])).toStrictEqual({ ok: false, error: 'invalid_request' });
      expect(await gateway.tidy(['nope'])).toStrictEqual({ ok: false, error: 'invalid_request' });
    });

    test('the export lists the files of the person, with their status and without keys', async () => {
      const store = makeStore();
      const id = await stored(store);
      const pending = await store.as(ANA).requestUpload(request({ kind: 'portrait', bytes: 50 }));
      const exported = await store.as(ANA).exportMine();
      expect(
        exported.ok && exported.value.map((file) => [file.id, file.status, file.kind]),
      ).toStrictEqual([
        [id, 'ready', 'image'],
        [pending.ok ? pending.value.assetId : '', 'pending', 'portrait'],
      ]);
      expect(JSON.stringify(exported)).not.toContain('u/');
    });
  });
}
