// Generated from src/infrastructure/supabase/serverTurnStore.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isObject, literal, readOrNull } from '../../domain/shared/schema.ts';
import { isUuid } from '../../server/ids.ts';
import type {
  AiGmMode,
  ClaimedCombat,
  CombatStepKind,
  StepEvent,
  StepFailure,
  TurnClaim,
  TurnPosition,
  TurnStore,
} from '../../server/turn/turnPorts.ts';

type Reply<T> = PromiseLike<{ data: T | null; error: { code?: string } | null }>;

const POSITION_COLUMNS = 'phase, gm_step, retry_at, busy_until';

/** Bypasses row level security: server only, never in the browser bundle. */
export type ServerTurnApi = {
  rpc(fn: 'claim_turn_step', args: { p_campaign: string; p_lease_seconds: number }): Reply<unknown>;
  rpc(
    fn: 'finish_turn_step',
    args: { p_campaign: string; p_lease: string; p_events: unknown; p_proposal: string | null },
  ): Reply<unknown>;
  rpc(
    fn: 'fail_turn_step',
    args: { p_campaign: string; p_lease: string; p_error: string; p_retryable: boolean },
  ): Reply<unknown>;
  rpc(
    fn: 'turn_progress',
    args: {
      p_campaign: string;
      p_lease: string;
      p_doing: string;
      p_step: number;
      p_max_steps: number;
    },
  ): Reply<unknown>;
  from(table: 'turn_states'): {
    select(columns: typeof POSITION_COLUMNS): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<unknown> };
    };
  };
  from(table: 'campaigns'): {
    select(columns: 'active_board_id'): {
      eq(column: 'id', value: string): { maybeSingle(): Reply<{ active_board_id: string | null }> };
    };
  };
  from(table: 'seat_characters'): {
    select(columns: 'character_id'): {
      eq(
        column: 'seat_id',
        value: string,
      ): {
        eq(column: 'principal', value: true): { maybeSingle(): Reply<{ character_id: string }> };
      };
    };
  };
};

const failed = (): never => {
  throw new Error('turn lookup failed');
};

async function read<T>(reply: Reply<T>): Promise<T | null> {
  const { data, error } = await reply;
  return error ? failed() : data;
}

const readPhase = literal<TurnPosition['phase']>('players', 'gm', 'companions');
const readGmStep = literal<NonNullable<TurnPosition['gmStep']>>('ai', 'review', 'person');

function positionOf(value: unknown, busy: boolean): TurnPosition {
  if (!isObject(value)) return failed();
  const { gm_step: gmStep, retry_at: retryAt } = value;
  return {
    phase: readOrNull(readPhase, value.phase) ?? failed(),
    gmStep: readOrNull(readGmStep, gmStep),
    retryAt: typeof retryAt === 'string' ? Date.parse(retryAt) : 0,
    busy,
  };
}

const readCombatKind = literal<CombatStepKind>('foe', 'answer', 'companion', 'close');

function combatOf(value: unknown): ClaimedCombat | undefined {
  if (value === undefined) return undefined;
  if (
    !isObject(value) ||
    !isUuid(value.combat_id) ||
    typeof value.round !== 'number' ||
    typeof value.position !== 'number'
  ) {
    return failed();
  }
  return {
    combatId: value.combat_id,
    round: value.round,
    position: value.position,
    kind: readOrNull(readCombatKind, value.kind) ?? failed(),
  };
}

const aiModeOf = (mode: unknown): AiGmMode | null =>
  mode === 'ia' || mode === 'copiloto' ? mode : null;

function claimOf(value: unknown): TurnClaim {
  const gmMode = isObject(value) ? aiModeOf(value.gm_mode) : null;
  if (
    !isObject(value) ||
    typeof value.round !== 'number' ||
    typeof value.attempt !== 'number' ||
    !isUuid(value.lease_id) ||
    !isUuid(value.owner_id) ||
    gmMode === null
  ) {
    return failed();
  }
  const combat = combatOf(value.combat);
  const common = {
    round: value.round,
    leaseId: value.lease_id,
    attempt: value.attempt,
    ownerId: value.owner_id,
    gmMode,
    ...(combat === undefined ? {} : { combat }),
  };
  if (value.step === 'gm' && typeof value.answering_upto === 'number') {
    return combat?.kind === 'companion'
      ? failed()
      : { ...common, step: 'gm', answeringUpto: value.answering_upto };
  }
  if (value.step === 'companion' && isUuid(value.seat_id)) {
    return combat !== undefined && combat.kind !== 'companion'
      ? failed()
      : { ...common, step: 'companion', seatId: value.seat_id };
  }
  return failed();
}

/** A companion's actor is its seat; the AI game master has none. */
function eventRow(event: StepEvent) {
  return {
    actor_kind: event.actor.kind,
    ...(event.actor.kind === 'companion' ? { actor_seat_id: event.actor.seatId } : {}),
    kind: event.kind,
    visibility: 'all',
    body:
      event.kind === 'speech'
        ? { token_id: event.body.tokenId, name: event.body.name, text: event.body.text }
        : event.body,
  };
}

export function createServerTurnStore(api: ServerTurnApi): TurnStore {
  return {
    async claim(campaignId, leaseSeconds) {
      const data = await read(
        api.rpc('claim_turn_step', { p_campaign: campaignId, p_lease_seconds: leaseSeconds }),
      );
      return data === null ? null : claimOf(data);
    },

    async finish(campaignId, leaseId, events, proposalId) {
      const data = await read(
        api.rpc('finish_turn_step', {
          p_campaign: campaignId,
          p_lease: leaseId,
          p_events: events.map(eventRow),
          p_proposal: proposalId,
        }),
      );
      return data === null ? null : positionOf(data, false);
    },

    async progress(campaignId, leaseId, { doing, step, maxSteps }) {
      await read(
        api.rpc('turn_progress', {
          p_campaign: campaignId,
          p_lease: leaseId,
          p_doing: doing,
          p_step: step,
          p_max_steps: maxSteps,
        }),
      );
    },

    async fail(campaignId, leaseId, error: StepFailure, retryable) {
      const data = await read(
        api.rpc('fail_turn_step', {
          p_campaign: campaignId,
          p_lease: leaseId,
          p_error: error,
          p_retryable: retryable,
        }),
      );
      return data === null ? null : positionOf(data, false);
    },

    async position(campaignId) {
      const data = await read(
        api
          .from('turn_states')
          .select(POSITION_COLUMNS)
          .eq('campaign_id', campaignId)
          .maybeSingle(),
      );
      return data === null
        ? null
        : positionOf(data, isObject(data) && typeof data.busy_until === 'string');
    },

    async activeBoard(campaignId) {
      const data = await read(
        api.from('campaigns').select('active_board_id').eq('id', campaignId).maybeSingle(),
      );
      return data?.active_board_id ?? null;
    },

    async companionOf(seatId) {
      const data = await read(
        api
          .from('seat_characters')
          .select('character_id')
          .eq('seat_id', seatId)
          .eq('principal', true)
          .maybeSingle(),
      );
      return data?.character_id ?? null;
    },
  };
}
