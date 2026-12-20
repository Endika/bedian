// Generated from src/server/rest/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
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
};

/** What a character has spent, by the number of sides of the die. */
export type SpentHitDice = Readonly<Record<string, number>>;

/** One person of the line of the record: the name the group knows, and what the rest did for them. */
export type RestedLine = {
  name: string;
  hp?: number;
  exhaustion?: { from: number; to: number };
  wakes?: true;
};

export type RestEvent = {
  actor: EventActor;
  body: { what: 'long'; day: number; who: readonly RestedLine[] };
};

/** One board as the write sees it: the version it was read at and the tokens that change. */
export type BoardWrite = { id: string; version: number; tokens: readonly TokenChange[] };

/** A sheet the plan was made from; the numbers are there only when they change. */
export type SheetWrite = {
  characterId: string;
  updatedAt: string;
  current?: number;
  temporary?: number;
};

export type RestWrite = {
  campaignId: string;
  /** The key of the line of the record, which is the key of the rest. */
  requestKey: string;
  /** The day the rest was made on, which is the one that ends. */
  day: number;
  boards: readonly BoardWrite[];
  sheets: readonly SheetWrite[];
  wear: readonly { characterId: string; spentHitDice: SpentHitDice }[];
  event: RestEvent;
};

export type RestApplyResult =
  | { applied: true; day: number }
  | { applied: false; reason: 'replayed' | 'combat_running' | 'day_moved' | 'stale' };

export type RestStore = {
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
  /** Whether a line with this key is in the record already, which is whether the rest was done. */
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /** Writes a rest all or nothing; see `rest_apply`. */
  apply(write: RestWrite): Promise<RestApplyResult>;
};
