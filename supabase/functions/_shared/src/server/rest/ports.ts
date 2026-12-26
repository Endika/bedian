// Generated from src/server/rest/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { FeatureCounter } from '../../domain/character/ClassFeatures.ts';
import type { Share } from '../../domain/mechanics/NeedsPolicy.ts';
import type { ClassHitDie } from '../../domain/mechanics/RestPolicy.ts';
import type { TokenChange } from '../combat/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';

/** What the rest function needs of a campaign. */
export type RestCampaign = {
  /** The owner rolls every die of a rest, so retrying one meets the same rolls. */
  ownerId: string;
  profileId: string;
};

/** A board as a rest reads it: the version it is at and the tokens on it. */
export type RestBoard = {
  id: string;
  version: number;
  tokens: readonly BoardToken[];
};

/** What the sheet of a character says that a rest looks at. */
export type RestSheet = {
  /** The text of its `updated_at` as it was read, which says whether the sheet changed since. */
  updatedAt: string;
  hitPoints: number;
  maxHitPoints: number;
  temporaryHitPoints: number;
  /** What a hit die adds to its roll. */
  constitutionModifier: number;
  /** The die and the levels of each of its classes. */
  classDice: readonly ClassHitDie[];
  /** What its sheet adds to the saving throw of each ability. */
  saveBonuses: Readonly<Record<string, number>>;
  /** What it counts between rests, with what a short one gives back. */
  counters: readonly FeatureCounter[];
  /** How many of each item it carries, whatever the stack it is in. */
  items: Readonly<Record<string, number>>;
};

/** Whether the table counts the food and the water of its days. */
export type NeedsMode = 'off' | 'count';

/** What a character has of hunger and thirst that its exhaustion does not say, and how many of its waterskins are empty. */
export type NeedsWear = {
  daysWithoutFood: number;
  hungerLevels: number;
  thirstLevels: number;
  emptyWaterskins: number;
};

/** What a character has spent, by the number of sides of the die. */
export type SpentHitDice = Readonly<Record<string, number>>;

/** One person of the line of the record: the name the group knows, and what the rest did for them. */
export type RestedLine = {
  name: string;
  hp?: number;
  exhaustion?: { from: number; to: number };
  wakes?: true;
  /** The sides of the hit die it spent. */
  die?: number;
  /** How much of the food and of the water it needed it had, when the table counts them. */
  food?: Share;
  water?: Share;
  /** The roll of its saving throw against hunger, and what it had to reach. */
  save?: { total: number; dc: number };
  /** The roll of its saving throw after a night without sleep, and what it had to reach. */
  sleep_save?: { total: number; dc: number };
  /** That hunger, thirst or lack of sleep killed it. */
  dies?: true;
};

/** What the record says of a rest: the kind of rest, the days it closed, that it was interrupted, or the die one person spent. */
export type RestEventBody = {
  what: 'long' | 'short' | 'sleepless' | 'spent';
  /** The day it was made on; the first of the days a journey closes. */
  day: number;
  /** The days a journey closed in a row, when it was more than one: the database moves the day by them. */
  days?: number;
  who: readonly RestedLine[];
  interrupted?: true;
  /** The rations the group ate, and whether it had food or water at hand, when the table counts them. */
  needs?: { rations: number; food_here?: true; water_near?: true };
};

export type RestEvent = {
  actor: EventActor;
  /** Everyone reads a line, unless it names someone the players are not shown. */
  visibility: 'all' | 'gm';
  body: RestEventBody;
};

/** One board as the write sees it: the version it was read at and the tokens that change. */
export type BoardWrite = { id: string; version: number; tokens: readonly TokenChange[] };

/** A sheet the plan was made from; the numbers are there only when they change. */
export type SheetWrite = {
  characterId: string;
  updatedAt: string;
  current?: number;
  temporary?: number;
  /** What leaves its equipment, by item: a stack that runs out is gone. */
  take?: Readonly<Record<string, number>>;
};

export type RestWrite = {
  campaignId: string;
  /** The key of the line of the record, which is the key of the rest. */
  requestKey: string;
  /** The day the rest was made on, which is the one that ends. */
  day: number;
  boards: readonly BoardWrite[];
  sheets: readonly SheetWrite[];
  wear: readonly {
    characterId: string;
    spentHitDice?: SpentHitDice;
    /** The counters of food and water once the day is over. */
    needs?: NeedsWear;
    /** The nights in a row without a long rest once the day is over, for a table that asks a save for them. */
    sleeplessNights?: number;
  }[];
  /** The characters whose spell slots come back: those that slept. */
  recovered: readonly string[];
  event: RestEvent;
};

export type RestApplyResult =
  | { applied: true; day: number }
  | { applied: false; reason: 'replayed' | 'combat_running' | 'day_moved' | 'stale' };

/** A short rest: it moves no day, and opens the window of those who may spend hit dice. */
export type ShortRestWrite = {
  campaignId: string;
  requestKey: string;
  day: number;
  /** The characters that may spend hit dice and get back the slots of Pact Magic: none when the rest was interrupted. */
  window: readonly string[];
  /** How many uses of each counter each of them gets back. */
  recovers: Readonly<Record<string, Readonly<Record<string, number>>>>;
  event: RestEvent;
};

export type ShortRestResult =
  { applied: true } | { applied: false; reason: 'replayed' | 'combat_running' | 'day_moved' };

/** One hit die spent by one character. */
export type SpendWrite = {
  campaignId: string;
  requestKey: string;
  characterId: string;
  sides: number;
  /** The most dice of that size the character has. */
  limit: number;
  /** What the roll heals, before the maximum. */
  heal: number;
  maxHitPoints: number;
  event: RestEvent;
};

export type SpendResult =
  { spent: true; healed: number } | { spent: false; reason: 'replayed' | 'closed' | 'unfit' };

/** What a rest reads of the table: its day, its boards and who is at it. */
export type RestTableReader = {
  campaignOf(campaignId: string): Promise<RestCampaign | null>;
  /** The day of the campaign: the first until a rest moves it. */
  day(campaignId: string): Promise<number>;
  combatRunning(campaignId: string): Promise<boolean>;
  /** Every board of the campaign, with its tokens. */
  boards(campaignId: string): Promise<readonly RestBoard[]>;
  /** The sheets among `characterIds` the table can read; a character that cannot be read is left out. */
  sheets(
    profileId: string,
    characterIds: readonly string[],
  ): Promise<ReadonlyMap<string, RestSheet>>;
  /** What the characters have spent; one that has spent nothing is left out. */
  spent(characterIds: readonly string[]): Promise<ReadonlyMap<string, SpentHitDice>>;
  /** The characters that an AI plays, each with the seat of the campaign it controls that is cast with it. */
  companions(campaignId: string): Promise<readonly { characterId: string; seatId: string }[]>;
};

/** The rules of food, water and sleep that the table plays with, and what its characters have of them. */
export type RestRules = {
  /** Whether the table counts food and water. */
  needsMode(campaignId: string): Promise<NeedsMode>;
  /** Makes the table count food and water, which starts every counter at 0, or stop; see `rest_needs`. */
  setNeeds(campaignId: string, mode: NeedsMode): Promise<void>;
  /** What the characters have of hunger and thirst; one that has none is left out. */
  wear(characterIds: readonly string[]): Promise<ReadonlyMap<string, NeedsWear>>;
  /** Whether the table asks a save for each night closed without a long rest. */
  sleepSaves(campaignId: string): Promise<boolean>;
  /** Makes the table ask that save, which starts every counter at 0, or stop; see `rest_sleep`. */
  setSleepSaves(campaignId: string, on: boolean): Promise<void>;
  /** The nights in a row each character has gone without a long rest; one that has none is left out. */
  sleepless(characterIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
};

/** The rests that were made. */
export type RestLedger = {
  /** The characters that may spend hit dice now, which nobody does while no short rest is open. */
  window(campaignId: string): Promise<readonly string[]>;
  /** Whether a line with this key is in the record already, which is whether the rest was done. */
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /** Writes a rest all or nothing; see `rest_apply`. */
  apply(write: RestWrite): Promise<RestApplyResult>;
  /** Opens or closes the window of a short rest; see `rest_short`. */
  openShort(write: ShortRestWrite): Promise<ShortRestResult>;
  /** Spends one hit die all or nothing; see `rest_spend`. */
  spend(write: SpendWrite): Promise<SpendResult>;
};

/** Everything a rest is kept with. */
export type RestStore = RestTableReader & RestRules & RestLedger;
