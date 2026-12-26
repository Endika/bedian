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

/** Why a spell was not cast from the sheet. */
export type CastError =
  | RestError
  | 'cast_by_ai'
  | 'spell_not_ready'
  | 'no_slot_needed'
  | 'no_slots_left'
  | 'armor_blocks';

export type RestResult<T> = { ok: true; value: T } | { ok: false; error: RestError };

/**
 * What a long rest does for a character of the table: `rests` gives it the whole rest, `wakes` only gets it up from
 * being stable, `refused` is a character that is dying and has to be seen to first, `out` one that is dead and
 * `unreadable` one whose sheet cannot be read.
 */
export type RestKind = 'rests' | 'wakes' | 'refused' | 'out' | 'unreadable';

export type Change = { from: number; to: number };

/** A rest is long, which ends the day, or short, which does not; a night without sleep ends the day with no rest. */
export type RestMode = 'long' | 'short' | 'sleepless';

/** What the game master asks to close: a kind of rest, for as many days in a row as a journey lasts. */
export type Trip = { kind: RestMode; days: number };

/** One night of long rest. */
export const ONE_NIGHT: Trip = { kind: 'long', days: 1 };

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

/** How much of what it needs a person had of food or of water. */
export type Share = 'all' | 'half' | 'little' | 'none';

/** Whether the table counts the food and the water of its days. */
export type NeedsMode = 'off' | 'count';

/** What the game master says of a day: where there is food or water at hand, and what somebody really had, by character. */
export type DayConditions = {
  foodHere: boolean;
  waterNear: boolean;
  corrections: Readonly<Record<string, { food?: Share; water?: Share }>>;
};

/** A day with food to buy nowhere and water near, with nothing corrected. */
export const ORDINARY_DAY: DayConditions = { foodHere: false, waterNear: true, corrections: {} };

/** What the day costs one character: what it eats and drinks, from whose rations, and how it ends for it. */
export type NeedsDiner = {
  characterId: string;
  food: Share;
  water: Share;
  /** Whose rations it eats, each with how many; its own first. */
  rations: readonly { fromId: string; count: number }[];
  /** The full waterskins it empties. */
  waterskins: number;
  /** The save it has to make, with its difficulty, or null when it makes none. */
  save: { abilityId: string; dc: number } | null;
  fate: 'survives' | 'dies' | 'diesIfSaveFails';
  /** The exhaustion it wakes up with if it passes its save (or has none) and if it fails. */
  exhaustion: { passed: number; failed: number };
};

/** What the day costs the group when the table counts food and water; `off` when it does not. */
export type NeedsPreview =
  | { mode: 'off' }
  | {
      mode: 'count';
      foodHere: boolean;
      waterNear: boolean;
      /** What nobody has to give: rations and waterskins that the group lacks. */
      missing: { rations: number; waterskins: number };
      diners: readonly NeedsDiner[];
    };

/** What a night costs one character at a table that asks a save for the nights without a long rest. */
export type SleepDiner = {
  characterId: string;
  /** The save the night asks of it, with its difficulty, or null when the night is a long rest. */
  save: { abilityId: string; dc: number } | null;
  /** What the night could do to it, whatever the cause: hunger, thirst or that save. */
  fate: NeedsDiner['fate'];
};

/** What the nights without a long rest ask of the group: `on` is whether the table asks a save for them. */
export type SleepPreview = { on: false } | { on: true; diners: readonly SleepDiner[] };

/** What a person is told of what their character carries of food and water. */
export type NeedsView = {
  rations: number;
  waterskins: { full: number; total: number };
  daysWithoutFood: number;
  /** How many levels of its exhaustion hunger holds until a day is eaten in full. */
  hungerLevels: number;
  thirstLevels: number;
};

/** What a journey of several days comes to for the group, told before it is made. */
export type JourneyPreview = {
  /** The days it was asked to close. */
  asked: number;
  /** The days it closes, which are fewer than asked when it stops before a night in which somebody could die. */
  days: number;
  /** The day the group stops on and who could die in the night it does not close; null when it does not stop. */
  stop: { day: number; characterIds: readonly string[] } | null;
  /** The rations that go over the days, by whose they are. */
  rations: readonly { fromId: string; count: number }[];
  /** What the group lacks over the days, and the first day it does; `from` is null when it never does. */
  missing: { rations: number; waterskins: number; from: number | null };
  /** Who arrives with exhaustion, and how much. */
  tired: readonly { characterId: string; exhaustion: number }[];
};

export type RestPreview = {
  day: number;
  members: readonly RestMember[];
  /** Null when the server does not count food and water. */
  needs: NeedsPreview | null;
  /** Null when the server does not know the save of the nights without sleep. */
  sleep: SleepPreview | null;
  /** Null for a single night, and for a server that does not know journeys. */
  journey: JourneyPreview | null;
};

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
  /** The days a long rest or a night without sleep is made for in a row: more than one is a journey. */
  days: number;
  /** Whether something stopped the rest: a short one then gives nothing and a long one counts as short. */
  interrupted: boolean;
  /** What the game master says of the day, for a table that counts food and water. */
  conditions: DayConditions;
  /** Whether the game master accepts that somebody dies of hunger, thirst or lack of sleep. */
  confirmDeaths: boolean;
};

/** The hit dice of a character, for who plays it or runs the table: what spending one rolls, if it can be spent now. */
export type HitDiceView = {
  characterId: string;
  hitPoints: { current: number; max: number };
  dice: readonly (HitDiceSize & { roll: string | null })[];
  /** Whether the character is in the short rest that is open, and so may spend them. */
  open: boolean;
  /** Null when the table does not count food and water. */
  needs: NeedsView | null;
};

export type SpendRequest = {
  campaignId: string;
  characterId: string;
  /** One per attempt of the person: asking again with the same key is the same die. */
  requestKey: string;
  sides: number;
};

export type CastRequest = {
  campaignId: string;
  characterId: string;
  /** One per attempt of the person: asking again with the same key casts it once. */
  requestKey: string;
  spellId: string;
  /** The level it is cast at; 0 for a cantrip. */
  level: number;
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
    conditions: DayConditions,
    trip: Trip,
  ): Promise<RestResult<RestPreview>>;
  /** Makes the table count food and water, or stop counting them. */
  setNeeds(campaignId: string, mode: NeedsMode): Promise<RestResult<NeedsMode>>;
  /** Makes the table ask a save for each night without a long rest, or stop asking it. */
  setSleepSaves(campaignId: string, on: boolean): Promise<RestResult<boolean>>;
  /** Makes the rest for the game master; answers the day that begins, or the one that stays for a short rest. A journey is all or nothing. */
  apply(request: RestRequest): Promise<RestResult<number>>;
  /** The hit dice of a character, or null when the person may not see them or the server has none to show. */
  hitDice(campaignId: string, characterId: string): Promise<RestResult<HitDiceView | null>>;
  /** Spends one hit die of a character in the short rest that is open. */
  spend(request: SpendRequest): Promise<RestResult<Spent>>;
  /** Casts a spell of a character of the person, at a table that a person runs. */
  cast(request: CastRequest): Promise<{ ok: true } | { ok: false; error: CastError }>;
};
