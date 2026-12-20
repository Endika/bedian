// Generated from src/application/rest/RestGateway.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type RestError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'combat_running'
  | 'invalid_target'
  | 'nobody_to_rest'
  | 'someone_is_dying'
  | 'no_short_rest'
  | 'cannot_spend'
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

/** A rest is long, which ends the day, or short, which does not. */
export type RestMode = 'long' | 'short';

/** How many hit dice of one size a character has, and how many it can still spend. */
export type HitDiceSize = { sides: number; total: number; left: number };

/** What a short rest is for a character of the table: whether it can start one, and the hit dice it has. */
export type ShortMember = { starts: boolean; dice: readonly HitDiceSize[] };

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
  /** Null when the server does not know short rests. */
  short: ShortMember | null;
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
  /** A long rest ends the day; a short one keeps it and lets those who rest spend hit dice. */
  kind: RestMode;
  /** Whether something stopped the rest: a short one then gives nothing and a long one counts as short. */
  interrupted: boolean;
};

/** The hit dice of a character, for who plays it or runs the table: what spending one rolls, if it can be spent now. */
export type HitDiceView = {
  characterId: string;
  hitPoints: { current: number; max: number };
  dice: readonly (HitDiceSize & { roll: string | null })[];
  /** Whether the character is in the short rest that is open, and so may spend them. */
  open: boolean;
};

export type SpendRequest = {
  campaignId: string;
  characterId: string;
  /** One per attempt of the person: asking again with the same key is the same die. */
  requestKey: string;
  sides: number;
};

/** What a spent die gave: the hit points gained, or null when the server does not say (a die asked again). */
export type Spent = { healed: number | null };

export type RestGateway = {
  /** The day of the table, which anyone at it may ask. */
  day(campaignId: string): Promise<RestResult<number>>;
  /** What a long rest would do for each character of the table, for its game master. Writes nothing. */
  preview(
    campaignId: string,
    characterIds: readonly string[] | null,
  ): Promise<RestResult<RestPreview>>;
  /** Makes the rest for the game master; answers the day that begins, or the one that stays for a short rest. */
  apply(request: RestRequest): Promise<RestResult<number>>;
  /** The hit dice of a character, or null when the person may not see them or the server has none to show. */
  hitDice(campaignId: string, characterId: string): Promise<RestResult<HitDiceView | null>>;
  /** Spends one hit die of a character in the short rest that is open. */
  spend(request: SpendRequest): Promise<RestResult<Spent>>;
};
