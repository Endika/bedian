// Generated from src/server/assets/confirmUploadHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { sniffImageType } from '../../domain/assets/imageHeader.ts';
import { parseConfirmBody } from './body.ts';
import type { AssetRow, AssetStore, ObjectStorage } from './ports.ts';
import { SNIFF_BYTES, typeOfKey } from './rules.ts';

export type ConfirmError = 'invalid_request' | 'not_found' | 'not_uploaded' | 'rejected';

export type ConfirmReply =
  | {
      ok: true;
      asset: Pick<AssetRow, 'id' | 'kind' | 'bytes' | 'width' | 'height'>;
    }
  | { ok: false; error: ConfirmError };

/**
 * Checks what was really uploaded against what was announced: size, type and the first bytes.
 * A file that does not match is deleted, object and row, and never becomes readable.
 */
export function createConfirmUploadHandler({
  store,
  storage,
}: {
  store: AssetStore;
  storage: ObjectStorage;
}) {
  return async (userId: string, body: unknown): Promise<ConfirmReply> => {
    const id = parseConfirmBody(body);
    if (!id) return { ok: false, error: 'invalid_request' };
    const asset = await store.findOwned(userId, id);
    if (!asset) return { ok: false, error: 'not_found' };
    const done = { ok: true, asset: pick(asset) } as const;
    if (asset.status === 'ready') return done;

    const object = await storage.head(asset.key);
    if (!object) return { ok: false, error: 'not_uploaded' };
    const type = typeOfKey(asset.key);
    let genuine = object.bytes === asset.bytes && object.type === type;
    if (genuine) {
      const start = await storage.readStart(asset.key, SNIFF_BYTES);
      genuine = start !== null && sniffImageType(start) === type;
    }
    if (!genuine) {
      await storage.remove(asset.key);
      await store.remove(asset.id);
      return { ok: false, error: 'rejected' };
    }
    await store.markReady(asset.id);
    return done;
  };
}

const pick = ({ id, kind, bytes, width, height }: AssetRow) => ({ id, kind, bytes, width, height });
