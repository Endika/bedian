// Generated from src/application/rest/RestGateway.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type RestError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'combat_running'
  | 'invalid_target'
  | 'nobody_to_rest'
  | 'someone_is_dying'
  | 'would_die'
  | 'no_short_rest'
  | 'cannot_spend'
  | 'day_moved'
  | 'conflict'
  | 'rate_limited'
  | 'unavailable'
  | 'network'
  | 'unknown';

export type CastError =
  | RestError
  | 'cast_by_ai'
  | 'spell_not_ready'
  | 'no_slot_needed'
  | 'no_slots_left'
  | 'armor_blocks';

export type RestResult<T> = { ok: true; value: T } | { ok: false; error: RestError };

/** `wakes`: only gets up from stable; `refused`: dying; `out`: dead. */
export type RestKind = 'rests' | 'wakes' | 'refused' | 'out' | 'unreadable';

export type Change = { from: number; to: number };

/** A long rest ends the day, a short one does not; `sleepless` ends it with no rest. */
export type RestMode = 'long' | 'short' | 'sleepless';

/** `days` in a row make a journey. */
export type Trip = { kind: RestMode; days: number };

export const ONE_NIGHT: Trip = { kind: 'long', days: 1 };

/** `left` is how many it can still spend. */
export type HitDiceSize = { sides: number; total: number; left: number };

export type ShortMember = { starts: boolean; dice: readonly HitDiceSize[] };

export type RestMember = {
  characterId: string;
  name: string;
  kind: RestKind;
  chosen: boolean;
  /** Null for a sheet that cannot be read. */
  hitPoints: (Change & { max: number }) | null;
  temporaryHitPoints: Change | null;
  exhaustion: Change | null;
  /** So the hit points above are a minimum. */
  dice: string | null;
  short: ShortMember;
};

export type Share = 'all' | 'half' | 'little' | 'none';

export type NeedsMode = 'off' | 'count';

/** `corrections`: what somebody really had, by character. */
export type DayConditions = {
  foodHere: boolean;
  waterNear: boolean;
  corrections: Readonly<Record<string, { food?: Share; water?: Share }>>;
};

export const ORDINARY_DAY: DayConditions = { foodHere: false, waterNear: true, corrections: {} };

export type NeedsDiner = {
  characterId: string;
  food: Share;
  water: Share;
  /** Its own first. */
  rations: readonly { fromId: string; count: number }[];
  waterskins: number;
  /** Null when it makes none. */
  save: { abilityId: string; dc: number } | null;
  fate: 'survives' | 'dies' | 'diesIfSaveFails';
  /** After passing (or having no save) and after failing. */
  exhaustion: { passed: number; failed: number };
};

export type NeedsPreview =
  | { mode: 'off' }
  | {
      mode: 'count';
      foodHere: boolean;
      waterNear: boolean;
      missing: { rations: number; waterskins: number };
      diners: readonly NeedsDiner[];
    };

export type SleepDiner = {
  characterId: string;
  /** Null when the night is a long rest. */
  save: { abilityId: string; dc: number } | null;
  /** From hunger, thirst or that save. */
  fate: NeedsDiner['fate'];
};

export type SleepPreview = { on: false } | { on: true; diners: readonly SleepDiner[] };

export type NeedsView = {
  rations: number;
  waterskins: { full: number; total: number };
  daysWithoutFood: number;
  /** Exhaustion levels held by hunger until a day is eaten in full. */
  hungerLevels: number;
  thirstLevels: number;
};

export type JourneyPreview = {
  asked: number;
  /** Fewer than asked when it stops before a night in which somebody could die. */
  days: number;
  /** Null when it does not stop. */
  stop: { day: number; characterIds: readonly string[] } | null;
  /** By whose they are. */
  rations: readonly { fromId: string; count: number }[];
  /** `from` is the first day short, null if never. */
  missing: { rations: number; waterskins: number; from: number | null };
  tired: readonly { characterId: string; exhaustion: number }[];
};

export type RestPreview = {
  day: number;
  members: readonly RestMember[];
  /** Null where the rules count no food and water. */
  needs: NeedsPreview | null;
  /** Null where the rules ask no save for a night without sleep. */
  sleep: SleepPreview | null;
  /** Null for a single night. */
  journey: JourneyPreview | null;
};

export type RestRequest = {
  campaignId: string;
  /** One per attempt: the same key is the same rest. */
  requestKey: string;
  /** The day that ends. */
  day: number;
  /** Null for everyone that can. */
  characterIds: readonly string[] | null;
  /** A short one keeps the day and opens hit dice spending. */
  kind: RestMode;
  /** More than one is a journey. */
  days: number;
  /** An interrupted short rest gives nothing; a long one counts as short. */
  interrupted: boolean;
  conditions: DayConditions;
  confirmDeaths: boolean;
};

export type HitDiceView = {
  characterId: string;
  hitPoints: { current: number; max: number };
  dice: readonly (HitDiceSize & { roll: string | null })[];
  /** In the open short rest, so may spend them. */
  open: boolean;
  /** Null when the table does not count food and water. */
  needs: NeedsView | null;
};

export type SpendRequest = {
  campaignId: string;
  characterId: string;
  /** One per attempt: the same key is the same die. */
  requestKey: string;
  sides: number;
};

export type CastRequest = {
  campaignId: string;
  characterId: string;
  /** One per attempt: the same key casts once. */
  requestKey: string;
  spellId: string;
  /** 0 for a cantrip. */
  level: number;
};

/** Null when the server does not say (a die asked again). */
export type Spent = { healed: number | null };

export type RestGateway = {
  day(campaignId: string): Promise<RestResult<number>>;
  /** Writes nothing. */
  preview(
    campaignId: string,
    characterIds: readonly string[] | null,
    conditions: DayConditions,
    trip: Trip,
  ): Promise<RestResult<RestPreview>>;
  setNeeds(campaignId: string, mode: NeedsMode): Promise<RestResult<NeedsMode>>;
  setSleepSaves(campaignId: string, on: boolean): Promise<RestResult<boolean>>;
  /** Answers the day that begins (unchanged for a short rest); journeys are all or nothing. */
  apply(request: RestRequest): Promise<RestResult<number>>;
  /** Null when the person may not see them or there are none. */
  hitDice(campaignId: string, characterId: string): Promise<RestResult<HitDiceView | null>>;
  spend(request: SpendRequest): Promise<RestResult<Spent>>;
  /** At a table a person runs. */
  cast(request: CastRequest): Promise<{ ok: true } | { ok: false; error: CastError }>;
};
