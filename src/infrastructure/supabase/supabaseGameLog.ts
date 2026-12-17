import type { GameLogGateway, GameLogResult } from '../../application/gamelog/GameLogGateway';
import { mapNetworkError } from './errors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseGameLogApi = {
  rpc(fn: 'export_game_events'): Reply<unknown>;
};

const isRows = (data: unknown): data is object[] =>
  Array.isArray(data) && data.every((row) => typeof row === 'object' && row !== null);

export function createSupabaseGameLog(api: SupabaseGameLogApi): GameLogGateway {
  return {
    async exportMine(): Promise<GameLogResult<readonly object[]>> {
      try {
        const { data, error } = await api.rpc('export_game_events');
        if (error) return { ok: false, error: mapNetworkError(error) };
        return isRows(data) ? { ok: true, value: data } : { ok: false, error: 'unknown' };
      } catch (error) {
        return { ok: false, error: mapNetworkError(error) };
      }
    },
  };
}
