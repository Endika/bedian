// Generated from src/server/combat/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { ClassFeature } from '../../domain/character/ClassFeatures.ts';
import type { Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import type { EventActor } from '../gamelog/ports.ts';

/** Who plays the turn of a slot of the order. */
export type Controller = 'gm' | 'player' | 'companion';

/** What the combat server needs of a campaign. */
export type CombatCampaign = {
  /** The owner rolls every die of a combat, so retrying an action meets the same rolls. */
  ownerId: string;
  profileId: string;
  gmMode: GmMode;
  activeBoardId: string | null;
};

/** What is remembered of a creature until its next turn begins. */
export type TurnMark = 'sneak-attack' | 'reckless' | 'flurry' | 'added-blow' | HitMark;

/** That a blow of the turn hurt the creature of a token, for whoever may add something to it. */
export type HitMark = `hit-${string}`;

const HIT = 'hit-';

export const hitMark = (tokenId: string): HitMark => `${HIT}${tokenId}`;

/** The creatures that the blows of the turn hurt, in order and once for each blow. */
export const hitIn = ({ marks }: Pick<CombatantRow, 'marks'>): string[] =>
  marks.flatMap((mark) => (mark.startsWith(HIT) ? [mark.slice(HIT.length)] : []));

/** One creature of the order, with what it has spent of its turn. */
export type CombatantRow = {
  tokenId: string;
  position: number;
  initiative: number;
  initiativeBonus: number;
  surprised: boolean;
  controller: Controller;
  seatId: string | null;
  movedFeet: number;
  dashes: number;
  actionUsed: boolean;
  bonusUsed: boolean;
  attacksMade: number;
  disengaged: boolean;
  dodging: boolean;
  reactionUsed: boolean;
  /** Whether it has used Action Surge in this turn, which it does once a turn at most. */
  surged: boolean;
  /** What it has done since its turn began that counts until the next one, such as a Sneak Attack. */
  marks: readonly TurnMark[];
  /** Whether its player keeps the reaction for something else, so that it makes no opportunity attack. */
  holdReaction: boolean;
  /** The round in which it fell in its own turn, whose end does not roll its first death save; null if it has not. */
  fellRound: number | null;
};

export type StoredCombat = {
  id: string;
  campaignId: string;
  boardId: string;
  round: number;
  /** The slot of the order whose turn it is. */
  position: number;
  version: number;
  combatants: CombatantRow[];
};

export type NewCombatant = Pick<
  CombatantRow,
  'tokenId' | 'position' | 'initiative' | 'initiativeBonus' | 'surprised' | 'controller' | 'seatId'
>;

/**
 * A line of the record about a combat, ready to be written as it is: `body` is in the snake case the
 * record keeps, and the database checks it.
 */
export type CombatEvent = {
  actor: EventActor;
  kind: 'combat' | 'combat_roll' | 'combat_effect' | 'combat_area';
  visibility: 'all' | 'gm';
  body: Readonly<Record<string, unknown>>;
};

/** What changes in a token; a key left out stays as it is. */
export type TokenChange = {
  id: string;
  hpCurrent?: number;
  conditions?: readonly string[];
  exhaustion?: number;
  deathSuccesses?: number;
  deathFailures?: number;
  stable?: boolean;
  /** The damage of each blow it took, which is told and not written. */
  blows?: readonly number[];
};

/**
 * What a creature spends of its turn: the counters add to what is there, the flags are set and never cleared. A key
 * left out stays as it is.
 */
export type SpentChange = {
  tokenId: string;
  movedFeet?: number;
  dashes?: number;
  attacksMade?: number;
  actionUsed?: boolean;
  bonusUsed?: boolean;
  disengaged?: boolean;
  dodging?: boolean;
  reactionUsed?: boolean;
  /** Gives the action back, with its attacks, and says that it has been given back. */
  surged?: true;
  /** Added to the ones it has. */
  marks?: readonly TurnMark[];
};

/** What changes on the sheet of a character; a key left out stays as it is. */
export type SheetChange = {
  characterId: string;
  current?: number;
  temporary?: number;
  /** The counter it spends of, one unless `uses` says how many, which goes up to `max` between rests. */
  use?: { counterId: string; max: number; uses?: number };
};

export type BeginResult =
  | { ok: true; combatId: string }
  | { ok: false; error: 'combat_running' | 'not_active_board' | 'unavailable' };

export type ApplyResult =
  { applied: true } | { applied: false; reason: 'replayed' | 'turn_moved' | 'stale' };

export type AdvanceResult = { ok: true } | { ok: false; reason: 'turn_moved' };

export type JoinResult = { ok: true } | { ok: false; reason: 'turn_moved' };

export type ApplyOutsideResult =
  { applied: true } | { applied: false; reason: 'replayed' | 'stale' | 'combat_running' };

export type CombatStore = {
  campaignOf(campaignId: string): Promise<CombatCampaign | null>;
  /** The combat of the campaign, or null when it has none. */
  current(campaignId: string): Promise<StoredCombat | null>;
  /** Starts the combat under `combatId` with its order and its first lines, at the first slot of the order. */
  begin(input: {
    combatId: string;
    campaignId: string;
    boardId: string;
    combatants: readonly NewCombatant[];
    events: readonly CombatEvent[];
    startedBy: string | null;
  }): Promise<BeginResult>;
  /**
   * What happens in a turn, once: only if the turn is still the one given and the board is at `boardVersion`,
   * and never twice with the same `requestKey`, which is the key of the first line.
   */
  apply(input: {
    combatId: string;
    round: number;
    position: number;
    requestKey: string;
    boardId: string;
    boardVersion: number;
    tokens: readonly TokenChange[];
    sheets: readonly SheetChange[];
    spent: readonly SpentChange[];
    events: readonly CombatEvent[];
  }): Promise<ApplyResult>;
  /** Sets whether a creature of the order keeps its reaction; says whether it was in the order. */
  holdReaction(combatId: string, tokenId: string, hold: boolean): Promise<boolean>;
  /** Whether a line with this key is in the record of the campaign already, which is whether the action was done. */
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /**
   * What happens to creatures when no combat is on, once: only if the board is at `boardVersion` and no combat has begun,
   * and never twice with the same `requestKey`, which is the key of the first line.
   */
  applyOutside(input: {
    campaignId: string;
    boardId: string;
    boardVersion: number;
    requestKey: string;
    tokens: readonly TokenChange[];
    sheets: readonly SheetChange[];
    events: readonly CombatEvent[];
  }): Promise<ApplyOutsideResult>;
  /**
   * Puts `combatants`, the whole order as it now is, in place of the one there was, only if the turn is still the one
   * given. The slot whose turn it is keeps it, whatever its number is now.
   */
  join(input: {
    combatId: string;
    round: number;
    position: number;
    combatants: readonly NewCombatant[];
    events: readonly CombatEvent[];
  }): Promise<JoinResult>;
  /** Passes the turn to a later slot, only if it is still the one given. */
  advance(input: {
    combatId: string;
    round: number;
    position: number;
    nextRound: number;
    nextPosition: number;
    events: readonly CombatEvent[];
  }): Promise<AdvanceResult>;
  /** Ends the combat with its last lines; says whether there was one still. */
  finish(
    combatId: string,
    events: readonly CombatEvent[],
    ended: readonly string[],
  ): Promise<boolean>;
};

/** The damage of an attack: dice such as `2d6+3`, or a fixed number such as `1`. */
export type DamageRoll = { dice: string; damageTypeId: string };

/** `against` is the only type of creature it hurts; without it, it hurts them all. */
export type AttackDamage = DamageRoll & { against?: string };

/** An attack a creature can make, with the distances in feet; `null` is a kind of reach it does not have. */
export type FighterAttack = {
  /** Where it comes from: an entry of a stat block, named, or a weapon of a sheet, by its id. */
  source: 'entry' | 'weapon';
  id: string;
  name: string;
  /** What the attack roll adds. */
  bonus: number;
  reachFeet: number | null;
  normalFeet: number | null;
  longFeet: number | null;
  /** What a hit deals, one roll for each. */
  damage: readonly AttackDamage[];
  /** Whether it is the Strength of a character that it hits with. */
  byStrength?: boolean;
  /** Whether the weapon is one a Sneak Attack is made with. */
  sneaky?: boolean;
};

/**
 * What the rules say of a creature that the token does not hold. What a plain token lacks is left out: no armour
 * class to hit, no attack of its own, no defence and no temporary hit points.
 */
/** A saving throw that an entry of a stat block asks for. */
export type FighterSave = {
  id: string;
  name: string;
  abilityId: AbilityId;
  dc: number;
  /** What a failure does; empty when a failure has other effects. */
  damage: readonly DamageRoll[];
  halfOnSuccess: boolean;
  /** A condition a failure gives, for a save made up on the spot. */
  conditionId?: string | null;
};

export type Fighter = {
  /** What its classes let it do in its turn, and what it has spent of the counter of each. */
  features?: readonly (ClassFeature & { spent: number })[];
  /** What its Divine Spark rolls, modifier included; the game master applies it. */
  divineSpark?: string | undefined;
  /** What is added to its initiative roll. */
  initiativeModifier: number;
  attacksPerAction: number;
  armorClass?: number;
  attacks?: readonly FighterAttack[];
  /** The dice its Sneak Attack adds, for a rogue. */
  sneakAttack?: string | undefined;
  /** What it adds to a saving throw, by ability; an ability it lists nothing for adds nothing. */
  saveBonuses?: Readonly<Record<string, number>>;
  /** The abilities whose saving throws it makes with advantage. */
  saveAdvantages?: readonly string[];
  /** The conditions it saves against with advantage, whatever the ability. */
  conditionSaveAdvantages?: readonly string[];
  /** Whether it rolls again a 1 on the d20 of its attacks and its saving throws. */
  rerollsOnes?: boolean;
  /** Whether it can still endure damage that would leave it at 0, and be left at 1. */
  endures?: boolean;
  saves?: readonly FighterSave[];
  defences?: Defences;
  /** The type of creature it is, as the rules name it; a plain token has none. */
  creatureTypeId?: string;
  /** The temporary hit points of a character, which only its sheet holds. */
  temporaryHitPoints?: number;
};

/** The table a fight is at: its campaign and the rules it plays by. */
export type FightTable = { campaignId: string; profileId: string };

export type Fighters = {
  /** The fighter of each token, by id, from its sheet or its stat block; a token that is neither is a plain one. */
  of(table: FightTable, tokens: readonly BoardToken[]): Promise<ReadonlyMap<string, Fighter>>;
};

export type CastSeat = { seatId: string; ai: boolean };

export type CastSeats = {
  /** The seat each of the characters is cast in, by character id; one that is cast in none is left out. */
  of(campaignId: string, characterIds: readonly string[]): Promise<ReadonlyMap<string, CastSeat>>;
};
