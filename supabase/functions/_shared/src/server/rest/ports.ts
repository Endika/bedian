// Generated from src/server/rest/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { FeatureCounter } from '../../domain/character/ClassFeatures.ts';
import type { Share } from '../../domain/mechanics/NeedsPolicy.ts';
import type { ClassHitDie } from '../../domain/mechanics/RestPolicy.ts';
import type { TokenChange } from '../combat/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';

export type RestCampaign = {
  /** The owner rolls every rest die, so a retried one meets the same rolls. */
  ownerId: string;
  profileId: string;
};

export type RestBoard = {
  id: string;
  version: number;
  tokens: readonly BoardToken[];
};

export type RestSheet = {
  /** The `updated_at` as read, to tell whether the sheet changed since. */
  updatedAt: string;
  hitPoints: number;
  maxHitPoints: number;
  temporaryHitPoints: number;
  constitutionModifier: number;
  classDice: readonly ClassHitDie[];
  /** By ability. */
  saveBonuses: Readonly<Record<string, number>>;
  counters: readonly FeatureCounter[];
  /** Over all stacks. */
  items: Readonly<Record<string, number>>;
};

export type NeedsMode = 'off' | 'count';

export type NeedsWear = {
  daysWithoutFood: number;
  hungerLevels: number;
  thirstLevels: number;
  emptyWaterskins: number;
};

/** By the number of sides of the die. */
export type SpentHitDice = Readonly<Record<string, number>>;

/** `name` is the one the group knows. */
export type RestedLine = {
  name: string;
  hp?: number;
  exhaustion?: { from: number; to: number };
  wakes?: true;
  /** Sides. */
  die?: number;
  /** Only when the table counts them. */
  food?: Share;
  water?: Share;
  /** Against hunger. */
  save?: { total: number; dc: number };
  /** After a night without sleep. */
  sleep_save?: { total: number; dc: number };
  /** From hunger, thirst or lack of sleep. */
  dies?: true;
};

export type RestEventBody = {
  what: 'long' | 'short' | 'sleepless' | 'spent';
  /** The first day, for a journey. */
  day: number;
  /** Set only for more than one: the database moves the day by them. */
  days?: number;
  who: readonly RestedLine[];
  interrupted?: true;
  /** Only when the table counts them. */
  needs?: { rations: number; food_here?: true; water_near?: true };
};

export type RestEvent = {
  actor: EventActor;
  /** `'gm'` when it names someone the players are not shown. */
  visibility: 'all' | 'gm';
  body: RestEventBody;
};

/** `version` as read; only the tokens that change. */
export type BoardWrite = { id: string; version: number; tokens: readonly TokenChange[] };

/** The numbers are present only when they change. */
export type SheetWrite = {
  characterId: string;
  updatedAt: string;
  current?: number;
  temporary?: number;
  /** A stack that runs out is gone. */
  take?: Readonly<Record<string, number>>;
};

export type RestWrite = {
  campaignId: string;
  /** The key of the rest too. */
  requestKey: string;
  /** The day that ends. */
  day: number;
  boards: readonly BoardWrite[];
  sheets: readonly SheetWrite[];
  wear: readonly {
    characterId: string;
    spentHitDice?: SpentHitDice;
    /** After the day. */
    needs?: NeedsWear;
    /** After the day, for tables that ask the save. */
    sleeplessNights?: number;
  }[];
  /** Spell slots come back to those who slept. */
  recovered: readonly string[];
  event: RestEvent;
};

export type RestApplyResult =
  | { applied: true; day: number }
  | { applied: false; reason: 'replayed' | 'combat_running' | 'day_moved' | 'stale' };

/** Moves no day; opens the hit dice window. */
export type ShortRestWrite = {
  campaignId: string;
  requestKey: string;
  day: number;
  /** They may spend hit dice and regain Pact Magic slots; none when interrupted. */
  window: readonly string[];
  /** Uses of each counter, by character. */
  recovers: Readonly<Record<string, Readonly<Record<string, number>>>>;
  event: RestEvent;
};

export type ShortRestResult =
  { applied: true } | { applied: false; reason: 'replayed' | 'combat_running' | 'day_moved' };

export type SpendWrite = {
  campaignId: string;
  requestKey: string;
  characterId: string;
  sides: number;
  /** Dice of that size the character has. */
  limit: number;
  /** Before the maximum. */
  heal: number;
  maxHitPoints: number;
  event: RestEvent;
};

export type SpendResult =
  { spent: true; healed: number } | { spent: false; reason: 'replayed' | 'closed' | 'unfit' };

export type RestTableReader = {
  campaignOf(campaignId: string): Promise<RestCampaign | null>;
  /** The first day until a rest moves it. */
  day(campaignId: string): Promise<number>;
  combatRunning(campaignId: string): Promise<boolean>;
  boards(campaignId: string): Promise<readonly RestBoard[]>;
  /** Unreadable characters are left out. */
  sheets(
    profileId: string,
    characterIds: readonly string[],
  ): Promise<ReadonlyMap<string, RestSheet>>;
  /** Those who spent nothing are left out. */
  spent(characterIds: readonly string[]): Promise<ReadonlyMap<string, SpentHitDice>>;
  companions(campaignId: string): Promise<readonly { characterId: string; seatId: string }[]>;
};

export type RestRules = {
  needsMode(campaignId: string): Promise<NeedsMode>;
  /** Turning it on starts every counter at 0. */
  setNeeds(campaignId: string, mode: NeedsMode): Promise<void>;
  /** Those with none are left out. */
  wear(characterIds: readonly string[]): Promise<ReadonlyMap<string, NeedsWear>>;
  /** For each night closed without a long rest. */
  sleepSaves(campaignId: string): Promise<boolean>;
  /** Turning it on starts every counter at 0. */
  setSleepSaves(campaignId: string, on: boolean): Promise<void>;
  /** In a row; those with none are left out. */
  sleepless(characterIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
};

export type RestLedger = {
  /** Empty while no short rest is open. */
  window(campaignId: string): Promise<readonly string[]>;
  /** True when the rest was done. */
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /** All or nothing; see `rest_apply`. */
  apply(write: RestWrite): Promise<RestApplyResult>;
  /** See `rest_short`. */
  openShort(write: ShortRestWrite): Promise<ShortRestResult>;
  /** All or nothing; see `rest_spend`. */
  spend(write: SpendWrite): Promise<SpendResult>;
};

export type RestStore = RestTableReader & RestRules & RestLedger;
