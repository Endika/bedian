import type {
  AssetError,
  AssetGateway,
  AssetResult,
  OwnAsset,
  StoredAsset,
} from '../../application/assets/AssetGateway';
import type { AssetsRoute } from '../../application/shared/functionRoutes';
import {
  dictionary,
  integer,
  list,
  literal,
  type Parser,
  shape,
  string,
} from '../../domain/shared/schema';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseAssetsApi = {
  functions: {
    invoke(
      name: `assets/${AssetsRoute}`,
      options: { body: Record<string, unknown> },
    ): Reply<unknown>;
  };
  rpc(fn: 'export_assets'): Reply<unknown>;
};

const CODES = codesOf<AssetError>({
  invalid_request: true,
  unsupported_type: true,
  too_large: true,
  quota_exceeded: true,
  not_found: true,
  not_uploaded: true,
  rejected: true,
});

const kind = literal<'image' | 'portrait'>('image', 'portrait');
const stored = shape({ id: string, kind, bytes: integer, width: integer, height: integer });
const confirmed = shape({ asset: stored });
const ownAsset = shape({
  id: string,
  kind,
  bytes: integer,
  width: integer,
  height: integer,
  status: literal<'pending' | 'ready'>('pending', 'ready'),
  created_at: string,
});

const ticket = shape({
  assetId: string,
  url: string,
  headers: shape({ 'Content-Type': string, 'Cache-Control': string }),
});
const signed = shape({ urls: dictionary(string), expiresAt: string });

export function createSupabaseAssets(api: SupabaseAssetsApi): AssetGateway {
  // A reply that does not have the expected shape throws `Mismatch`, which `mapFunctionError` reads as `unknown`.
  const guarded = async <T>(run: () => Promise<T>): Promise<AssetResult<T>> => {
    try {
      return { ok: true, value: await run() };
    } catch (error) {
      return { ok: false, error: await mapFunctionError(error, CODES) };
    }
  };

  const call = <T>(route: AssetsRoute, body: Record<string, unknown>, parse: Parser<T>) =>
    guarded(async () => {
      const { data, error } = await api.functions.invoke(`assets/${route}`, { body });
      if (error) throw error;
      return parse(data);
    });

  return {
    requestUpload: ({ kind: fileKind, type, bytes, width, height }) =>
      call('upload-url', { kind: fileKind, type, bytes, width, height }, ticket),

    confirmUpload: (assetId) =>
      call('confirm-upload', { assetId }, (data): StoredAsset => confirmed(data).asset),

    signUrls: (assetIds) => call('sign', { assetIds: [...assetIds] }, signed),

    tidy: (assetIds) => call('tidy', { assetIds: [...assetIds] }, () => null),

    exportMine: () =>
      guarded(async () => {
        const { data, error } = await api.rpc('export_assets');
        if (error) throw error;
        return list(ownAsset)(data).map(
          (row): OwnAsset => ({
            id: row.id,
            kind: row.kind,
            bytes: row.bytes,
            width: row.width,
            height: row.height,
            status: row.status,
            createdAt: row.created_at,
          }),
        );
      }),
  };
}
