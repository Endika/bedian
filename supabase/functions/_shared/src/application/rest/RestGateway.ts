// Generated from src/application/rest/RestGateway.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type RestError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'combat_running'
  | 'invalid_target'
  | 'nobody_to_rest'
  | 'someone_is_dying'
  | 'day_moved'
  | 'conflict'
  | 'rate_limited'
  | 'unavailable'
  | 'network'
  | 'unknown';

export type RestResult<T> = { ok: true; value: T } | { ok: false; error: RestError };

/**
 * What a long rest does for a character of the table: `rests` gives it the whole rest, `wakes` only gets it up from
 * being stable, `refused` is a character that is dying and has to be seen to first, `out` one that is dead and
 * `unreadable` one whose sheet cannot be read.
 */
export type RestKind = 'rests' | 'wakes' | 'refused' | 'out' | 'unreadable';

export type Change = { from: number; to: number };

/** One character of the table as the game master is told what the rest would do for it. */
export type RestMember = {
  characterId: string;
  name: string;
  kind: RestKind;
  /** Whether the rest is for it. */
  chosen: boolean;
  /** Null for a sheet that cannot be read. */
  hitPoints: (Change & { max: number }) | null;
  temporaryHitPoints: Change | null;
  exhaustion: Change | null;
  /** The dice the server rolls for it when the rest is made, so that the hit points above are a minimum. */
  dice: string | null;
};

export type RestPreview = { day: number; members: readonly RestMember[] };

export type RestRequest = {
  campaignId: string;
  /** One per attempt of the person: asking again with the same key is the same rest. */
  requestKey: string;
  /** The day the person saw, which is the one that ends. */
  day: number;
  /** Who rests, or null for everyone that can. */
  characterIds: readonly string[] | null;
};

export type RestGateway = {
  /** The day of the table, which anyone at it may ask. */
  day(campaignId: string): Promise<RestResult<number>>;
  /** What a long rest would do for each character of the table, for its game master. Writes nothing. */
  preview(
    campaignId: string,
    characterIds: readonly string[] | null,
  ): Promise<RestResult<RestPreview>>;
  /** Ends the day with a long rest, for the game master; answers the day that begins. */
  apply(request: RestRequest): Promise<RestResult<number>>;
};
