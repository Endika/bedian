// Generated from src/infrastructure/supabase/serverHomebrewTables.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewRuling, HomebrewTable } from '../../domain/mechanics/homebrewAtTable.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const RULING_COLUMNS = 'character_id, item_id, content, verdict';

export type RulingRow = {
  character_id: string;
  item_id: string;
  content: string;
  verdict: HomebrewRuling['verdict'];
};

/** The slice of a service-role Supabase client that reads what a table decided on the homebrew items. */
export type ServerHomebrewApi = {
  from(table: 'homebrew_rulings'): {
    select(columns: typeof RULING_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): { in(column: 'character_id', values: readonly string[]): Reply<RulingRow[]> };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'gm_mode'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ gm_mode: string }> };
    };
  };
};

/** Says, for each of the characters, how its homebrew items stand at the table. */
export async function homebrewTables(
  api: ServerHomebrewApi,
  campaignId: string,
  characterIds: readonly string[],
): Promise<(characterId: string) => HomebrewTable> {
  const [rulings, campaign] = await Promise.all([
    api
      .from('homebrew_rulings')
      .select(RULING_COLUMNS)
      .eq('campaign_id', campaignId)
      .in('character_id', characterIds),
    api.from('campaigns').select('gm_mode').eq('id', campaignId).maybeSingle(),
  ]);
  const rows = rulings.data;
  const table = campaign.data;
  if (rulings.error || campaign.error || rows === null || table === null) {
    throw new Error('homebrew lookup failed');
  }
  return (characterId) => ({
    campaignId,
    humanGm: table.gm_mode !== 'ia',
    rulings: rows
      .filter((row) => row.character_id === characterId)
      .map(({ item_id, content, verdict }) => ({ itemId: item_id, content, verdict })),
  });
}
