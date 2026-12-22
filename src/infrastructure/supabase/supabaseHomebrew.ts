import type { SeatResult } from '../../application/campaign/CampaignSeats';
import type { HomebrewGrants } from '../../application/campaign/HomebrewGrants';
import type { HomebrewRulings } from '../../application/campaign/HomebrewRulings';
import { parseHomebrewItem } from '../../application/character/homebrewDto';
import { readOrNull } from '../../application/character/schema';
import type { HomebrewItem } from '../../domain/character/Homebrew';
import { type HomebrewVerdict, homebrewContent } from '../../domain/mechanics/homebrewAtTable';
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
  /** Row level security decides who reads: the owner of the character. */
  from(table: 'homebrew_grants'): {
    select(columns: 'id, item'): {
      eq(
        column: 'character_id',
        value: string,
      ): {
        order(
          column: 'created_at',
          options: { ascending: true },
        ): Reply<{ id: string; item: unknown }[]>;
      };
    };
  };
  rpc(
    fn: 'homebrew_grant',
    args: { p_campaign: string; p_character: string; p_item: HomebrewItem; p_content: string },
  ): Reply<null>;
  rpc(fn: 'homebrew_grant_close', args: { p_grant: string }): Reply<null>;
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

export function createSupabaseHomebrew(api: SupabaseHomebrewApi): HomebrewRulings & HomebrewGrants {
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

    grant: (campaignId, characterId, item) =>
      attempt(async () => {
        const { error } = await api.rpc('homebrew_grant', {
          p_campaign: campaignId,
          p_character: characterId,
          p_item: item,
          p_content: homebrewContent(item),
        });
        return error ? failure(error, mapSeatError) : { ok: true, value: null };
      }),

    waiting: (characterId) =>
      attempt(async () => {
        const { data, error } = await api
          .from('homebrew_grants')
          .select('id, item')
          .eq('character_id', characterId)
          .order('created_at', { ascending: true });
        if (error || data === null) return failure(error, mapSeatError);
        return {
          ok: true,
          // One that no sheet could hold is left out: it would make the whole sheet unreadable.
          value: data.flatMap(({ id, item }) => {
            const read = readOrNull(parseHomebrewItem, item);
            return read ? [{ id, item: read }] : [];
          }),
        };
      }),

    close: (grantId) =>
      attempt(async () => {
        const { error } = await api.rpc('homebrew_grant_close', { p_grant: grantId });
        return error ? failure(error, mapSeatError) : { ok: true, value: null };
      }),
  };
}
