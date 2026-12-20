// Generated from src/domain/mechanics/NeedsPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';

/** How much of what a creature needs for a day it got: all of it, at least half, some but less than half, or none. */
export type Share = 'all' | 'half' | 'little' | 'none';

/** What a creature ate and drank in a day. */
export interface Intake {
  readonly food: Share;
  readonly water: Share;
}

/** What the rules keep of a creature to tell how hunger and thirst treat it. */
export interface NeedState {
  /** Levels of exhaustion, 0 to 6. */
  readonly exhaustion: number;
  /** The days in a row it has eaten nothing. */
  readonly daysWithoutFood: number;
  /** How many of its levels of exhaustion come from hunger and stay until it eats a full day. */
  readonly hungerLevels: number;
  /** How many of its levels of exhaustion come from thirst and stay until it drinks a full day. */
  readonly thirstLevels: number;
}

/** A saving throw that the end of the day asks for. Whoever calls rolls it. */
export interface NeedSave {
  readonly abilityId: AbilityId;
  readonly dc: number;
}

/** Somebody at the table, with what they carry. */
export interface Diner {
  readonly id: string;
  /** The boards it is on: it takes food from those who share one with it. */
  readonly boards: readonly string[];
  readonly state: NeedState;
  readonly rations: number;
  readonly fullWaterskins: number;
}

/** What the place gives for free and what the game master corrected. */
export interface Surroundings {
  /** There is food at hand (an inn, a hunt): nobody spends rations and everybody eats all they need. */
  readonly foodHere: boolean;
  /** There is water at hand: nobody spends waterskins and everybody drinks all they need. */
  readonly waterNear: boolean;
  /** What the game master says somebody really had, by id; it changes what happens to them, not what they spent. */
  readonly corrections: Readonly<Record<string, Partial<Intake>>>;
}

/** Rations that one creature took from another (or from itself) for the day. */
export interface Taken {
  readonly fromId: string;
  readonly rations: number;
}

/** What the end of the day is for one creature when it is not known yet whether it passes its save. */
export type Fate = 'survives' | 'dies' | 'diesIfSaveFails';

/** What a day costs one creature. */
export interface DinerCost {
  readonly id: string;
  readonly intake: Intake;
  /** Where its rations came from, its own first. */
  readonly taken: readonly Taken[];
  /** The full waterskins it empties. */
  readonly waterskins: number;
  readonly save: NeedSave | null;
  /** Its state once the day is over if it passes the save (or has none). */
  readonly ifPassed: NeedState;
  /** Its state once the day is over if it fails the save (the same as `ifPassed` when it has none). */
  readonly ifFailed: NeedState;
  readonly fate: Fate;
}

/** What a day costs a group. */
export interface DayCost {
  readonly diners: readonly DinerCost[];
  /** What the group lacks of what it needs: rations and waterskins that nobody has to give. */
  readonly missing: { readonly rations: number; readonly waterskins: number };
}

/** The rules of hunger, thirst and sleep for one creature. They must be pure and deterministic: whoever calls rolls the dice. */
export interface NeedsRules {
  /** The rations a creature eats in a day. */
  readonly portionsPerDay: number;
  /** The full waterskins a creature drinks in a day. */
  readonly waterskinsPerDay: number;
  /** The item of the equipment that a day of food is. */
  readonly rationItemId: string;
  /** The item of the equipment that holds water. */
  readonly waterskinItemId: string;
  /** How much of what it needs a creature got, given what it got and what it needs. */
  shareOf(got: number, needed: number): Share;
  /** What a creature adds to the roll of the save the end of the day asks of it, given the bonus of its sheet. */
  saveModifier(state: NeedState, bonus: number): number;
  /** The save the end of the day asks of a creature that took in `intake`, or null when it asks none. */
  endOfDay(state: NeedState, intake: Intake): NeedSave | null;
  /** The creature when the day is over; `savePassed` only matters when `endOfDay` asked for a save. */
  afterDay(state: NeedState, intake: Intake, savePassed: boolean): NeedState;
  /** The exhaustion that is left once a long rest took it to `restedExhaustion` and what hunger and thirst hold back. */
  exhaustionAfterRest(state: NeedState, restedExhaustion: number): number;
  /** Whether the creature dies of the state it is in. */
  isFatal(state: NeedState): boolean;
  /** The save a night closed without a long rest asks of a creature that went through `nightsBefore` of them in a row. */
  sleeplessSave(nightsBefore: number): NeedSave;
  /** The exhaustion of a creature after such a night, given the one it had and whether it passed the save. */
  afterSleepless(exhaustion: number, savePassed: boolean): number;
}

/** How a profile makes hunger and thirst tell: its rules for one creature and what they come to for a group. */
export interface NeedsPolicy extends NeedsRules {
  /** What a day costs a group. */
  dayCost(diners: readonly Diner[], surroundings: Surroundings): DayCost;
}
