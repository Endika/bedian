// Generated from src/infrastructure/supabase/serverLastingEffects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type KeptEffect,
  type LastingEffect,
  type LastingStore,
  readLastingEffect,
} from '../../server/combat/lastingEffects.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const COLUMNS = 'token_id, effect';

/** The slice of a service-role Supabase client that reads what the creatures of a board keep up. */
export type LastingReadApi = {
  from(table: 'lasting_effects'): {
    select(columns: typeof COLUMNS): {
      in(
        column: 'token_id',
        values: readonly string[],
      ): Reply<{ token_id: string; effect: unknown }[]>;
    };
  };
};

/** The same, to write it too. It bypasses row level security: only a server host builds it. */
export type ServerLastingApi = LastingReadApi & {
  rpc(
    fn: 'lasting_effect_keep',
    args: { p_token: string; p_effect: LastingEffect },
  ): Reply<boolean>;
};

const failed = (): never => {
  throw new Error('lasting effects call failed');
};

/** What the creatures keep up; an effect that cannot be read is as if it were not there. */
export async function lastingEffectsOf(
  api: LastingReadApi,
  tokenIds: readonly string[],
): Promise<KeptEffect[]> {
  const { data, error } = await api
    .from('lasting_effects')
    .select(COLUMNS)
    .in('token_id', tokenIds);
  if (error || data === null) return failed();
  return data.flatMap((row) => {
    const effect = readLastingEffect(row.effect);
    return effect === null ? [] : [{ casterId: row.token_id, effect }];
  });
}

export const createServerLastingEffects = (api: ServerLastingApi): LastingStore => ({
  of: (tokenIds) => lastingEffectsOf(api, tokenIds),
  async keep({ casterId, effect }) {
    const { data, error } = await api.rpc('lasting_effect_keep', {
      p_token: casterId,
      p_effect: effect,
    });
    return error || data === null ? failed() : data;
  },
});
