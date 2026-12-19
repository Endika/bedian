// Generated from src/infrastructure/supabase/serverCombatStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  AdvanceResult,
  ApplyOutsideResult,
  ApplyResult,
  BeginResult,
  CastSeats,
  CombatantRow,
  CombatCampaign,
  CombatEvent,
  CombatStore,
  Controller,
  JoinResult,
  NewCombatant,
  SpentChange,
  StoredCombat,
} from '../../server/combat/ports.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

type Json = Record<string, unknown>;

type EventRow = {
  actor_kind: 'person' | 'ai_gm' | 'companion';
  actor_user_id: string | null;
  actor_seat_id: string | null;
  kind: CombatEvent['kind'];
  visibility: CombatEvent['visibility'];
  audience_user_id: null;
  body: CombatEvent['body'];
};

const COMBAT_COLUMNS = 'id, campaign_id, board_id, round, turn_position, version';
const COMBATANT_COLUMNS =
  'token_id, position, initiative, initiative_bonus, surprised, controller, seat_id, moved_feet, dashes, action_used, bonus_used, attacks_made, disengaged, dodging, reaction_used';
const CAST_COLUMNS = 'character_id, seat_id, campaign_seats!inner(campaign_id, controller)';

type CombatRow = {
  id: string;
  campaign_id: string;
  board_id: string;
  round: number;
  turn_position: number;
  version: number;
};

type CombatantColumns = {
  token_id: string;
  position: number;
  initiative: number;
  initiative_bonus: number;
  surprised: boolean;
  controller: Controller;
  seat_id: string | null;
  moved_feet: number;
  dashes: number;
  action_used: boolean;
  bonus_used: boolean;
  attacks_made: number;
  disengaged: boolean;
  dodging: boolean;
  reaction_used: boolean;
};

type CastRow = {
  character_id: string;
  seat_id: string;
  campaign_seats: { campaign_id: string; controller: 'player' | 'ai' };
};

/**
 * The slice of a service-role Supabase client the combat function uses to keep a combat. It bypasses row
 * level security, so it must only ever be built inside an Edge Function.
 */
export type ServerCombatApi = {
  from(table: 'campaigns'): {
    select(columns: 'owner_id, profile_id, active_board_id'): {
      eq(
        column: 'id',
        value: string,
      ): {
        maybeSingle(): Reply<{
          owner_id: string;
          profile_id: string;
          active_board_id: string | null;
        }>;
      };
    };
  };
  from(table: 'combats'): {
    select(columns: typeof COMBAT_COLUMNS): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<CombatRow> };
    };
  };
  from(table: 'combatants'): {
    select(columns: typeof COMBATANT_COLUMNS): {
      eq(
        column: 'combat_id',
        value: string,
      ): {
        order(column: 'position', options: { ascending: true }): Reply<CombatantColumns[]>;
      };
    };
  };
  from(table: 'game_events'): {
    select(columns: 'seq'): {
      eq(
        column: 'campaign_id',
        value: string,
      ): {
        eq(column: 'request_key', value: string): { limit(count: 1): Reply<{ seq: number }[]> };
      };
    };
  };
  from(table: 'seat_characters'): {
    select(columns: typeof CAST_COLUMNS): {
      eq(
        column: 'campaign_seats.campaign_id',
        value: string,
      ): { in(column: 'character_id', values: readonly string[]): Reply<CastRow[]> };
    };
  };
  rpc(
    fn: 'combat_begin',
    args: {
      p_campaign: string;
      p_board: string;
      p_combatants: readonly Json[];
      p_events: readonly EventRow[];
      p_started_by: string | null;
      p_id: string;
    },
  ): Reply<string>;
  rpc(
    fn: 'combat_apply',
    args: {
      p_combat: string;
      p_round: number;
      p_position: number;
      p_request_key: string;
      p_board: string;
      p_board_version: number;
      p_tokens: readonly Json[];
      p_sheets: readonly Json[];
      p_spent: readonly Json[];
      p_events: readonly EventRow[];
    },
  ): Reply<{ applied: boolean; reason?: string }>;
  rpc(
    fn: 'board_apply_effects',
    args: {
      p_campaign: string;
      p_board: string;
      p_board_version: number;
      p_request_key: string;
      p_tokens: readonly Json[];
      p_sheets: readonly Json[];
      p_events: readonly EventRow[];
    },
  ): Reply<{ applied: boolean; reason?: string }>;
  rpc(
    fn: 'combat_join',
    args: {
      p_combat: string;
      p_round: number;
      p_position: number;
      p_combatants: readonly Json[];
      p_events: readonly EventRow[];
    },
  ): Reply<{ applied: boolean }>;
  rpc(
    fn: 'combat_advance',
    args: {
      p_combat: string;
      p_round: number;
      p_position: number;
      p_next_round: number;
      p_next_position: number;
      p_events: readonly EventRow[];
    },
  ): Reply<{ applied: boolean }>;
  rpc(
    fn: 'combat_finish',
    args: { p_combat: string; p_events: readonly EventRow[] },
  ): Reply<boolean>;
};

const toEventRow = ({ actor, kind, visibility, body }: CombatEvent): EventRow => ({
  actor_kind: actor.kind,
  actor_user_id: actor.kind === 'person' ? actor.userId : null,
  actor_seat_id: actor.kind === 'companion' ? actor.seatId : null,
  kind,
  visibility,
  audience_user_id: null,
  body,
});

const toCombatantJson = (member: NewCombatant): Json => ({
  token_id: member.tokenId,
  position: member.position,
  initiative: member.initiative,
  initiative_bonus: member.initiativeBonus,
  surprised: member.surprised,
  controller: member.controller,
  seat_id: member.seatId,
});

const toCombatant = (row: CombatantColumns): CombatantRow => ({
  tokenId: row.token_id,
  position: row.position,
  initiative: row.initiative,
  initiativeBonus: row.initiative_bonus,
  surprised: row.surprised,
  controller: row.controller,
  seatId: row.seat_id,
  movedFeet: row.moved_feet,
  dashes: row.dashes,
  actionUsed: row.action_used,
  bonusUsed: row.bonus_used,
  attacksMade: row.attacks_made,
  disengaged: row.disengaged,
  dodging: row.dodging,
  reactionUsed: row.reaction_used,
});

const toTokenChange = ({
  id,
  hpCurrent,
  conditions,
  exhaustion,
  deathSuccesses,
  deathFailures,
  stable,
}: Parameters<CombatStore['apply']>[0]['tokens'][number]): Json => ({
  id,
  ...(hpCurrent === undefined ? {} : { hp_current: hpCurrent }),
  ...(conditions === undefined ? {} : { conditions }),
  ...(exhaustion === undefined ? {} : { exhaustion }),
  ...(deathSuccesses === undefined ? {} : { death_successes: deathSuccesses }),
  ...(deathFailures === undefined ? {} : { death_failures: deathFailures }),
  ...(stable === undefined ? {} : { stable }),
});

const toSheetChange = ({
  characterId,
  current,
  temporary,
}: Parameters<CombatStore['apply']>[0]['sheets'][number]): Json => ({
  character_id: characterId,
  ...(current === undefined ? {} : { current }),
  ...(temporary === undefined ? {} : { temporary }),
});

const toSpentChange = ({
  tokenId,
  movedFeet,
  dashes,
  attacksMade,
  actionUsed,
  bonusUsed,
  disengaged,
  dodging,
  reactionUsed,
}: SpentChange): Json => ({
  token_id: tokenId,
  ...(movedFeet === undefined ? {} : { moved_feet: movedFeet }),
  ...(dashes === undefined ? {} : { dashes }),
  ...(attacksMade === undefined ? {} : { attacks_made: attacksMade }),
  ...(actionUsed === undefined ? {} : { action_used: actionUsed }),
  ...(bonusUsed === undefined ? {} : { bonus_used: bonusUsed }),
  ...(disengaged === undefined ? {} : { disengaged }),
  ...(dodging === undefined ? {} : { dodging }),
  ...(reactionUsed === undefined ? {} : { reaction_used: reactionUsed }),
});

export function createServerCombatStore(api: ServerCombatApi): CombatStore {
  return {
    async campaignOf(campaignId): Promise<CombatCampaign | null> {
      const { data, error } = await api
        .from('campaigns')
        .select('owner_id, profile_id, active_board_id')
        .eq('id', campaignId)
        .maybeSingle();
      if (error) throw new Error('campaign lookup failed');
      return data
        ? {
            ownerId: data.owner_id,
            profileId: data.profile_id,
            activeBoardId: data.active_board_id,
          }
        : null;
    },

    async current(campaignId): Promise<StoredCombat | null> {
      const found = await api
        .from('combats')
        .select(COMBAT_COLUMNS)
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (found.error) throw new Error('combat lookup failed');
      const combat = found.data;
      if (!combat) return null;
      const order = await api
        .from('combatants')
        .select(COMBATANT_COLUMNS)
        .eq('combat_id', combat.id)
        .order('position', { ascending: true });
      if (order.error || !order.data) throw new Error('combatants lookup failed');
      return {
        id: combat.id,
        campaignId: combat.campaign_id,
        boardId: combat.board_id,
        round: combat.round,
        position: combat.turn_position,
        version: combat.version,
        combatants: order.data.map(toCombatant),
      };
    },

    async begin(input): Promise<BeginResult> {
      const { data, error } = await api.rpc('combat_begin', {
        p_campaign: input.campaignId,
        p_board: input.boardId,
        p_combatants: input.combatants.map(toCombatantJson),
        p_events: input.events.map(toEventRow),
        p_started_by: input.startedBy,
        p_id: input.combatId,
      });
      if (!error && typeof data === 'string') return { ok: true, combatId: data };
      if (error?.code === '55000') return { ok: false, error: 'combat_running' };
      if (error?.code === '22023') return { ok: false, error: 'not_active_board' };
      return { ok: false, error: 'unavailable' };
    },

    async apply(input): Promise<ApplyResult> {
      const { data, error } = await api.rpc('combat_apply', {
        p_combat: input.combatId,
        p_round: input.round,
        p_position: input.position,
        p_request_key: input.requestKey,
        p_board: input.boardId,
        p_board_version: input.boardVersion,
        p_tokens: input.tokens.map(toTokenChange),
        p_sheets: input.sheets.map(toSheetChange),
        p_spent: input.spent.map(toSpentChange),
        p_events: input.events.map(toEventRow),
      });
      if (error || !data) throw new Error('combat apply failed');
      if (data.applied) return { applied: true };
      const reason = data.reason;
      if (reason === 'replayed' || reason === 'turn_moved' || reason === 'stale') {
        return { applied: false, reason };
      }
      throw new Error('combat apply failed');
    },

    async done(campaignId, requestKey): Promise<boolean> {
      const { data, error } = await api
        .from('game_events')
        .select('seq')
        .eq('campaign_id', campaignId)
        .eq('request_key', requestKey)
        .limit(1);
      if (error || !data) throw new Error('record lookup failed');
      return data.length > 0;
    },

    async applyOutside(input): Promise<ApplyOutsideResult> {
      const { data, error } = await api.rpc('board_apply_effects', {
        p_campaign: input.campaignId,
        p_board: input.boardId,
        p_board_version: input.boardVersion,
        p_request_key: input.requestKey,
        p_tokens: input.tokens.map(toTokenChange),
        p_sheets: input.sheets.map(toSheetChange),
        p_events: input.events.map(toEventRow),
      });
      if (error || !data) throw new Error('effects apply failed');
      if (data.applied) return { applied: true };
      const reason = data.reason;
      if (reason === 'replayed' || reason === 'stale' || reason === 'combat_running') {
        return { applied: false, reason };
      }
      throw new Error('effects apply failed');
    },

    async join(input): Promise<JoinResult> {
      const { data, error } = await api.rpc('combat_join', {
        p_combat: input.combatId,
        p_round: input.round,
        p_position: input.position,
        p_combatants: input.combatants.map(toCombatantJson),
        p_events: input.events.map(toEventRow),
      });
      if (error || !data) throw new Error('combat join failed');
      return data.applied ? { ok: true } : { ok: false, reason: 'turn_moved' };
    },

    async advance(input): Promise<AdvanceResult> {
      const { data, error } = await api.rpc('combat_advance', {
        p_combat: input.combatId,
        p_round: input.round,
        p_position: input.position,
        p_next_round: input.nextRound,
        p_next_position: input.nextPosition,
        p_events: input.events.map(toEventRow),
      });
      if (error || !data) throw new Error('combat advance failed');
      return data.applied ? { ok: true } : { ok: false, reason: 'turn_moved' };
    },

    async finish(combatId, events): Promise<boolean> {
      const { data, error } = await api.rpc('combat_finish', {
        p_combat: combatId,
        p_events: events.map(toEventRow),
      });
      if (error || typeof data !== 'boolean') throw new Error('combat finish failed');
      return data;
    },
  };
}

export function createServerCastSeats(api: ServerCombatApi): CastSeats {
  return {
    async of(campaignId, characterIds) {
      if (characterIds.length === 0) return new Map();
      const { data, error } = await api
        .from('seat_characters')
        .select(CAST_COLUMNS)
        .eq('campaign_seats.campaign_id', campaignId)
        .in('character_id', characterIds);
      if (error || !data) throw new Error('cast lookup failed');
      return new Map(
        data.map(({ character_id, seat_id, campaign_seats }) => [
          character_id,
          { seatId: seat_id, ai: campaign_seats.controller === 'ai' },
        ]),
      );
    },
  };
}
