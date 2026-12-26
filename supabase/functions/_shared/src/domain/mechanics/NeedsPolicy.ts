// Generated from src/domain/mechanics/NeedsPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';

export type Share = 'all' | 'half' | 'little' | 'none';

export interface Intake {
  readonly food: Share;
  readonly water: Share;
}

export interface NeedState {
  /** 0 to 6. */
  readonly exhaustion: number;
  /** In a row, having eaten nothing. */
  readonly daysWithoutFood: number;
  /** Exhaustion levels from hunger, kept until it eats a full day. */
  readonly hungerLevels: number;
  /** Exhaustion levels from thirst, kept until it drinks a full day. */
  readonly thirstLevels: number;
}

export interface NeedSave {
  readonly abilityId: AbilityId;
  readonly dc: number;
}

export interface Diner {
  readonly id: string;
  /** It takes food from those who share a board with it. */
  readonly boards: readonly string[];
  readonly state: NeedState;
  readonly rations: number;
  readonly fullWaterskins: number;
}

/** Free from the place, and the game master's corrections. */
export interface Surroundings {
  /** Food at hand (an inn, a hunt): nobody spends rations and everybody eats enough. */
  readonly foodHere: boolean;
  /** Nobody spends waterskins and everybody drinks enough. */
  readonly waterNear: boolean;
  /** What somebody really had, by id: changes what happens to them, not what they spent. */
  readonly corrections: Readonly<Record<string, Partial<Intake>>>;
}

export interface Taken {
  readonly fromId: string;
  readonly rations: number;
}

export type Fate = 'survives' | 'dies' | 'diesIfSaveFails';

export interface DinerCost {
  readonly id: string;
  readonly intake: Intake;
  /** Its own first. */
  readonly taken: readonly Taken[];
  readonly waterskins: number;
  readonly save: NeedSave | null;
  /** If it passes the save or has none. */
  readonly ifPassed: NeedState;
  /** Same as `ifPassed` when there is no save. */
  readonly ifFailed: NeedState;
  readonly fate: Fate;
}

export interface DayCost {
  readonly diners: readonly DinerCost[];
  /** What nobody has to give. */
  readonly missing: { readonly rations: number; readonly waterskins: number };
}

export interface NeedsRules {
  readonly portionsPerDay: number;
  readonly waterskinsPerDay: number;
  readonly rationItemId: string;
  readonly waterskinItemId: string;
  shareOf(got: number, needed: number): Share;
  /** To the roll of the end of day save, given the sheet bonus. */
  saveModifier(state: NeedState, bonus: number): number;
  /** Null when it asks none. */
  endOfDay(state: NeedState, intake: Intake): NeedSave | null;
  /** `savePassed` only matters when `endOfDay` asked for a save. */
  afterDay(state: NeedState, intake: Intake, savePassed: boolean): NeedState;
  /** After a long rest left `restedExhaustion`: hunger and thirst hold theirs back. */
  exhaustionAfterRest(state: NeedState, restedExhaustion: number): number;
  /** Of the state it is in. */
  isFatal(state: NeedState): boolean;
  /** For a night without a long rest, after `nightsBefore` in a row. */
  sleeplessSave(nightsBefore: number): NeedSave;
  /** After such a night. */
  afterSleepless(exhaustion: number, savePassed: boolean): number;
}

/** Rules must be pure and deterministic: the caller rolls. */
export interface NeedsPolicy extends NeedsRules {
  dayCost(diners: readonly Diner[], surroundings: Surroundings): DayCost;
}
