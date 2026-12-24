// Generated from src/infrastructure/supabase/serverAssetStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AssetRow, AssetStore, NewAsset } from '../../server/assets/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const ASSET_COLUMNS = 'id, key, kind, bytes, width, height, status';
const STALE_COLUMNS = 'id, key';

/**
 * The slice of a service-role Supabase client the assets function uses. It bypasses row level
 * security, so it must only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerAssetsApi = {
  from(table: 'assets'): {
    select(columns: 'bytes'): { eq(column: 'owner_id', value: string): Reply<{ bytes: number }[]> };
    select(columns: typeof ASSET_COLUMNS): {
      eq(
        column: 'owner_id',
        value: string,
      ): { eq(column: 'id', value: string): { maybeSingle(): Reply<AssetRow> } };
    };
    select(columns: typeof STALE_COLUMNS): {
      eq(
        column: 'owner_id',
        value: string,
      ): {
        eq(
          column: 'status',
          value: 'pending',
        ): { lt(column: 'created_at', value: string): Reply<{ id: string; key: string }[]> };
      };
    };
    insert(row: NewAsset): Reply<null>;
    update(values: { status: 'ready' }): { eq(column: 'id', value: string): Reply<null> };
    delete(): { eq(column: 'id', value: string): Reply<null> };
  };
  rpc(
    fn: 'assets_unused',
    args: { p_owner: string; p_before: string },
  ): Reply<{ id: string; key: string }[]>;
  rpc(
    fn: 'assets_unused_among',
    args: { p_owner: string; p_ids: string[] },
  ): Reply<{ id: string; key: string }[]>;
  rpc(
    fn: 'assets_visible',
    args: { p_user: string; p_ids: string[] },
  ): Reply<{ id: string; key: string }[]>;
  rpc(fn: 'delete_account_of', args: { p_user: string }): Reply<null>;
};

const QUOTA_CODE = '54000';

export function createServerAssetStore(api: ServerAssetsApi): AssetStore {
  const assets = () => api.from('assets');
  const check = (error: unknown, what: string): void => {
    if (error) throw new Error(`assets ${what} failed`);
  };

  return {
    async usage(ownerId) {
      const { data, error } = await assets().select('bytes').eq('owner_id', ownerId);
      check(error, 'usage');
      const rows = data ?? [];
      return { files: rows.length, bytes: rows.reduce((total, row) => total + row.bytes, 0) };
    },

    async insertPending(asset) {
      const { error } = await assets().insert(asset);
      if (!error) return { ok: true };
      return { ok: false, error: error.code === QUOTA_CODE ? 'quota' : 'unavailable' };
    },

    async findOwned(ownerId, id) {
      const { data, error } = await assets()
        .select(ASSET_COLUMNS)
        .eq('owner_id', ownerId)
        .eq('id', id)
        .maybeSingle();
      check(error, 'lookup');
      return data;
    },

    async markReady(id) {
      const { error } = await assets().update({ status: 'ready' }).eq('id', id);
      check(error, 'update');
    },

    async remove(id) {
      const { error } = await assets().delete().eq('id', id);
      check(error, 'delete');
    },

    async stalePending(ownerId, before) {
      const { data, error } = await assets()
        .select(STALE_COLUMNS)
        .eq('owner_id', ownerId)
        .eq('status', 'pending')
        .lt('created_at', before.toISOString());
      check(error, 'cleanup lookup');
      return data ?? [];
    },

    async unused(ownerId, before) {
      const { data, error } = await api.rpc('assets_unused', {
        p_owner: ownerId,
        p_before: before.toISOString(),
      });
      check(error, 'unused lookup');
      return data ?? [];
    },

    async unusedAmong(ownerId, ids) {
      const { data, error } = await api.rpc('assets_unused_among', {
        p_owner: ownerId,
        p_ids: [...ids],
      });
      check(error, 'unused lookup');
      return data ?? [];
    },

    async visible(userId, ids) {
      const { data, error } = await api.rpc('assets_visible', { p_user: userId, p_ids: [...ids] });
      check(error, 'visibility lookup');
      return data ?? [];
    },

    async deleteAccount(userId) {
      const { error } = await api.rpc('delete_account_of', { p_user: userId });
      check(error, 'account deletion');
    },
  };
}
