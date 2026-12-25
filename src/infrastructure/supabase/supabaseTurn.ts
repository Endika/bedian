import type {
  Advanced,
  TurnError,
  TurnGateway,
  TurnResult,
} from '../../application/table/TurnGateway';
import { IDLE_TURN, TURN_COLUMNS, turnStateFromRow } from '../../application/table/TurnState';
import { ADVANCE_ACTION } from '../../domain/campaign/turn/turnRequest';
import { isObject, literal, Mismatch, type Parser, readOrNull } from '../../domain/shared/schema';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseTurnApi = {
  functions: { invoke(name: 'gm', options: { body: object }): Reply<unknown> };
  rpc(fn: 'end_gm_answer', args: { p_campaign: string; p_round: number }): Reply<boolean>;
  rpc(fn: 'retry_turn', args: { p_campaign: string }): Reply<boolean>;
  /** Row level security decides who reads it: the members of the campaign. */
  from(table: 'turn_states'): {
    select(columns: typeof TURN_COLUMNS): {
      eq(column: 'campaign_id', value: string): { maybeSingle(): Reply<unknown> };
    };
  };
};

const CODES = codesOf<Exclude<TurnError, 'not_ready'>>({
  not_found: true,
  unavailable: true,
  bridge_down: true,
});

/** What the database says while the migration of the turn is not live: the table or the function is not there. */
const MISSING = ['PGRST202', 'PGRST205', '42P01'];

const isMissing = (error: unknown): boolean =>
  isObject(error) && MISSING.includes(String(error.code));

const ran = literal<Advanced['ran']>('gm', 'proposal', 'companion', 'none');
const next = literal<Advanced['next']>('run', 'wait', 'idle', 'ask');

/** Only the two fields are read: the server may say more in a later version. */
const advanced: Parser<Advanced> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return { ran: ran(value.ran), next: next(value.next) };
};

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/**
 * The round of a table over the database and the `gm` function. The function is the one the app was
 * given, so that the local bridge answers `advance` when the app plays against it.
 */
export function createSupabaseTurn(api: SupabaseTurnApi): TurnGateway {
  const failed = async (error: unknown): Promise<TurnResult<never>> => ({
    ok: false,
    error: isMissing(error) ? 'not_ready' : await mapFunctionError(error, CODES),
  });

  const guarded = async <T>(run: () => Promise<TurnResult<T>>): Promise<TurnResult<T>> => {
    try {
      return await run();
    } catch (error) {
      return failed(error);
    }
  };

  const flag = (data: unknown): TurnResult<boolean> =>
    typeof data === 'boolean' ? { ok: true, value: data } : UNKNOWN;

  return {
    read: (campaignId) =>
      guarded(async () => {
        const { data, error } = await api
          .from('turn_states')
          .select(TURN_COLUMNS)
          .eq('campaign_id', campaignId)
          .maybeSingle();
        if (error) return failed(error);
        if (data === null) return { ok: true, value: IDLE_TURN };
        const state = turnStateFromRow(data);
        return state ? { ok: true, value: state } : UNKNOWN;
      }),

    advance: (campaignId, goOn = false) =>
      guarded(async () => {
        const { data, error } = await api.functions.invoke('gm', {
          body: { action: ADVANCE_ACTION, campaignId, ...(goOn ? { goOn } : {}) },
        });
        if (error) return failed(error);
        const answer = readOrNull(advanced, data);
        return answer ? { ok: true, value: answer } : UNKNOWN;
      }),

    endGmAnswer: (campaignId, round) =>
      guarded(async () => {
        const { data, error } = await api.rpc('end_gm_answer', {
          p_campaign: campaignId,
          p_round: round,
        });
        return error ? failed(error) : flag(data);
      }),

    retry: (campaignId) =>
      guarded(async () => {
        const { data, error } = await api.rpc('retry_turn', { p_campaign: campaignId });
        return error ? failed(error) : flag(data);
      }),
  };
}
