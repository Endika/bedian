import type { SeatResult } from '../../application/campaign/CampaignSeats';
import type { HomebrewRulings } from '../../application/campaign/HomebrewRulings';
import type { HomebrewVerdict } from '../../domain/mechanics/homebrewAtTable';
import { attempt as attemptOf, failure, mapSeatError } from './errors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

const COLUMNS = 'character_id, item_id, content, verdict';

export type HomebrewRulingRow = {
  character_id: string;
  item_id: string;
  content: string;
  verdict: HomebrewVerdict;
};

export type SupabaseHomebrewApi = {
  /** Row level security decides who reads: the members of the table. */
  from(table: 'homebrew_rulings'): {
    select(columns: typeof COLUMNS): {
      eq(column: 'campaign_id', value: string): Reply<HomebrewRulingRow[]>;
    };
  };
  rpc(
    fn: 'homebrew_rule',
    args: {
      p_campaign: string;
      p_character: string;
      p_item: string;
      p_content: string;
      p_verdict: HomebrewVerdict;
    },
  ): Reply<null>;
};

export function createSupabaseHomebrew(api: SupabaseHomebrewApi): HomebrewRulings {
  const attempt = <T>(run: () => Promise<SeatResult<T>>) => attemptOf(run, mapSeatError);
  return {
    list: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('homebrew_rulings')
          .select(COLUMNS)
          .eq('campaign_id', campaignId);
        if (error || data === null) return failure(error, mapSeatError);
        return {
          ok: true,
          value: data.map(({ character_id, item_id, content, verdict }) => ({
            characterId: character_id,
            itemId: item_id,
            content,
            verdict,
          })),
        };
      }),

    rule: (campaignId, { characterId, itemId, content, verdict }) =>
      attempt(async () => {
        const { error } = await api.rpc('homebrew_rule', {
          p_campaign: campaignId,
          p_character: characterId,
          p_item: itemId,
          p_content: content,
          p_verdict: verdict,
        });
        return error ? failure(error, mapSeatError) : { ok: true, value: null };
      }),
  };
}
