// Generated from src/infrastructure/supabase/serverCampaignBoards.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  BoardActivator,
  BoardSources,
  CastPlacement,
  PartyLocator,
} from '../../server/board/ports.ts';
import { done, type Reply } from './boardReply.ts';

// The key is named because the marks of what was noticed relate boards and tokens too.
const PARTY_COLUMNS = 'id, tokens!tokens_board_id_fkey!inner(id)';
const CAST_COLUMNS = 'character_id, campaign_seats!inner(campaign_id)';
const PLACED_COLUMNS = 'tokens!tokens_board_id_fkey(character_id)';
const REAL_PARTY = 'owner_id.not.is.null,character_id.not.is.null';

/**
 * The slice of a service-role Supabase client it uses. It bypasses row level security, so it must
 * only ever be built inside an Edge Function, never in the browser bundle.
 */
export type ServerCampaignBoardsApi = {
  from(table: 'boards'): {
    select(columns: typeof PLACED_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): Reply<{ tokens: { character_id: string | null }[] }[]>;
    };
    select(columns: typeof PARTY_COLUMNS): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        neq(
          column: 'id',
          value: string,
        ): {
          eq(
            column: 'tokens.side',
            value: 'party',
          ): {
            or(
              filters: typeof REAL_PARTY,
              options: { referencedTable: 'tokens' },
            ): {
              order(column: 'updated_at', options: { ascending: false }): Reply<{ id: string }[]>;
            };
          };
        };
      };
    };
    select(columns: 'id'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(
          column: 'source_map_id',
          value: string,
        ): {
          order(
            column: 'created_at',
            options: { ascending: false },
          ): { limit(count: 1): Reply<{ id: string }[]> };
        };
      };
    };
  };
  from(table: 'seat_characters'): {
    select(columns: typeof CAST_COLUMNS): {
      eq(
        column: 'campaign_seats.campaign_id',
        value: string,
      ): {
        order(
          column: 'created_at',
          options: { ascending: true },
        ): Reply<{ character_id: string }[]>;
      };
    };
  };
  rpc(
    fn: 'board_activate',
    args: {
      p_board_id: string;
    },
  ): Reply<null>;
};

export function createServerBoardActivator(api: ServerCampaignBoardsApi): BoardActivator {
  return {
    async activate(boardId) {
      return done(await api.rpc('board_activate', { p_board_id: boardId }));
    },
  };
}

export function createServerBoardSources(api: ServerCampaignBoardsApi): BoardSources {
  return {
    async newestFrom(campaignId, mapId) {
      const { data, error } = await api
        .from('boards')
        .select('id')
        .eq('campaign_id', campaignId)
        .eq('source_map_id', mapId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw new Error('board lookup failed');
      return data?.[0]?.id ?? null;
    },
  };
}

export function createServerPartyLocator(api: ServerCampaignBoardsApi): PartyLocator {
  return {
    async holdingParty(campaignId, exceptId) {
      const { data, error } = await api
        .from('boards')
        .select(PARTY_COLUMNS)
        .eq('campaign_id', campaignId)
        .neq('id', exceptId)
        .eq('tokens.side', 'party')
        .or(REAL_PARTY, { referencedTable: 'tokens' })
        .order('updated_at', { ascending: false });
      if (error || !data) throw new Error('party lookup failed');
      return data.map(({ id }) => id);
    },
  };
}

export function createServerCastPlacement(api: ServerCampaignBoardsApi): CastPlacement {
  return {
    async unplacedIn(campaignId) {
      const { data: cast, error: castError } = await api
        .from('seat_characters')
        .select(CAST_COLUMNS)
        .eq('campaign_seats.campaign_id', campaignId)
        .order('created_at', { ascending: true });
      const { data: boards, error: boardsError } = await api
        .from('boards')
        .select(PLACED_COLUMNS)
        .eq('campaign_id', campaignId);
      if (castError || cast === null || boardsError || boards === null) {
        throw new Error('cast placement lookup failed');
      }
      const placed = new Set(boards.flatMap(({ tokens }) => tokens.map((t) => t.character_id)));
      return cast.map(({ character_id }) => character_id).filter((id) => !placed.has(id));
    },
  };
}
