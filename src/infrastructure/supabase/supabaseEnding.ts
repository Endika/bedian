import type {
  Ending,
  EndingError,
  EndingGateway,
  EndingOutcome,
  EndingResult,
} from '../../application/campaign/play/EndingGateway';
import {
  boolean,
  integer,
  isObject,
  list,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../../domain/shared/schema';

type Reply = PromiseLike<{ data: unknown; error: unknown }>;

export type SupabaseEndingApi = {
  rpc(fn: 'campaign_ending', args: { p_campaign: string }): Reply;
  rpc(fn: 'campaign_end', args: { p_campaign: string; p_xp: number }): Reply;
};

/** What the database says while the migration is not live. */
const CODES: Readonly<Record<string, EndingError>> = {
  PGRST202: 'not_ready',
  '42501': 'forbidden',
};

const errorOf = (error: unknown): EndingError => {
  if (error instanceof TypeError) return 'network';
  return (isObject(error) ? CODES[String(error.code)] : undefined) ?? 'unknown';
};

const endingOf: Parser<Ending> = shape({
  ended: boolean,
  beaten: list(string),
  party: list(shape({ name: string, level: integer })),
});

const session = nullable(integer);

const outcomeOf: Parser<EndingOutcome> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  if (boolean(value.changed)) return { kind: 'done', session: session(value.session) };
  const { reason } = value;
  if (reason !== 'already_ended' && reason !== 'combat_running') throw new Mismatch();
  return { kind: reason };
};

async function answer<T>(asked: () => Reply, parse: Parser<T>): Promise<EndingResult<T>> {
  try {
    const { data, error } = await asked();
    if (error) return { ok: false, error: errorOf(error) };
    const value = readOrNull(parse, data);
    return value === null ? { ok: false, error: 'unknown' } : { ok: true, value };
  } catch (error) {
    return { ok: false, error: errorOf(error) };
  }
}

/** The end of an adventure over the database, which checks who asks and does it all at once. */
export const createSupabaseEnding = (api: SupabaseEndingApi): EndingGateway => ({
  read: (campaignId) =>
    answer(() => api.rpc('campaign_ending', { p_campaign: campaignId }), endingOf),
  end: (campaignId, xp) =>
    answer(() => api.rpc('campaign_end', { p_campaign: campaignId, p_xp: xp }), outcomeOf),
});
