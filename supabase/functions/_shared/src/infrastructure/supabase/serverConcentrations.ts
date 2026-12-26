// Generated from src/infrastructure/supabase/serverConcentrations.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Concentration, ConcentrationStore } from '../../server/combat/concentration.ts';
import { toEventRow } from './combatRows.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const COLUMNS = 'character_id, spell_id, level';

type Row = { character_id: string; spell_id: string; level: number };

/** The slice of a service-role Supabase client that reads what the characters concentrate on. */
export type ConcentrationReadApi = {
  from(table: 'character_concentration'): {
    select(columns: typeof COLUMNS): {
      in(column: 'character_id', values: readonly string[]): Reply<Row[]>;
    };
  };
};

/** The same, to end it too. It bypasses row level security: only a server host builds it. */
export type ServerConcentrationApi = {
  from(table: 'character_concentration'): ReturnType<ConcentrationReadApi['from']> & {
    delete(): { eq(column: 'character_id', value: string): Reply<unknown> };
  };
  rpc(fn: 'concentration_drop', args: { p_token: string }): Reply<unknown>;
  rpc(
    fn: 'concentration_saved',
    args: {
      p_campaign: string;
      p_request_key: string;
      p_token: string;
      p_kept: boolean;
      p_events: readonly ReturnType<typeof toEventRow>[];
    },
  ): Reply<unknown>;
};

const failed = (): never => {
  throw new Error('concentration call failed');
};

/** What each of the characters concentrates on. */
export async function concentrationsOf(
  api: ConcentrationReadApi,
  characterIds: readonly string[],
): Promise<Concentration[]> {
  const { data, error } = await api
    .from('character_concentration')
    .select(COLUMNS)
    .in('character_id', characterIds);
  if (error || data === null) return failed();
  return data.map((row) => ({
    characterId: row.character_id,
    spellId: row.spell_id,
    level: row.level,
  }));
}

export function createServerConcentrations(api: ServerConcentrationApi): ConcentrationStore {
  return {
    of: (characterIds) => concentrationsOf(api, characterIds),
    async end(characterId) {
      const { error } = await api
        .from('character_concentration')
        .delete()
        .eq('character_id', characterId);
      if (error) failed();
    },
    async drop(tokenId) {
      const { error } = await api.rpc('concentration_drop', { p_token: tokenId });
      if (error) failed();
    },
    async tested({ campaignId, requestKey, tokenId, kept, events }) {
      const { error } = await api.rpc('concentration_saved', {
        p_campaign: campaignId,
        p_request_key: requestKey,
        p_token: tokenId,
        p_kept: kept,
        p_events: events.map(toEventRow),
      });
      if (error) failed();
    },
  };
}
