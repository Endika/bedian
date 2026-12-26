// Generated from src/domain/mechanics/CombatPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';

/** Which side a combatant is on in the initiative order; at a tie the party goes before the foes. */
export type InitiativeSide = 'party' | 'foe';

/**
 * One slot of the initiative order. Identical creatures roll once and share it, so a slot holds
 * all of their ids. `tiebreak` is a number the caller draws at random, for when everything else ties.
 */
export interface InitiativeEntry {
  readonly ids: readonly string[];
  readonly initiative: number;
  readonly modifier: number;
  readonly side: InitiativeSide;
  readonly tiebreak: number;
}

/** What the rules look at of a creature's state in a fight. */
export interface CombatState {
  /** The ids of the conditions it has, exhaustion included. */
  readonly conditions: readonly string[];
  /** Levels of exhaustion, 0 to 6. */
  readonly exhaustion: number;
  readonly dodging: boolean;
  /** Whether it attacks recklessly until its next turn: better with its Strength, and easier to hit. */
  readonly reckless?: boolean;
  /** The abilities whose saving throws it makes with advantage, by what it is or wears. */
  readonly saveAdvantages?: readonly string[] | undefined;
  /** The conditions it saves against with advantage, whatever the ability. */
  readonly conditionSaveAdvantages?: readonly string[] | undefined;
}

export interface Combatant {
  readonly speedFeet: number;
  readonly attacksPerAction: number;
}

export interface TurnAllowance {
  /** The feet it can walk this turn. */
  readonly movementFeet: number;
  /** The feet that taking the Dash action adds. */
  readonly dashFeet: number;
  /** The feet that standing up from prone costs; 0 when it is not prone. */
  readonly standUpFeet: number;
  readonly attacksPerAction: number;
  readonly canAct: boolean;
  readonly canReact: boolean;
}

export interface AttackSituation {
  readonly distanceFeet: number;
  readonly ranged: boolean;
  /** Whether the attack uses the Strength of the attacker. */
  readonly byStrength?: boolean | undefined;
  readonly longRange: boolean;
  /** Whether the attacker has a hostile creature within 5 feet that can act. */
  readonly hostileAdjacent: boolean;
}

export interface AttackMode {
  readonly mode: 'advantage' | 'disadvantage' | 'normal';
  /** Whether a hit is a critical hit. */
  readonly autoCrit: boolean;
  /** What is added to the d20, zero or negative. */
  readonly penalty: number;
}

/** One step of a creature that moves, with the feet between it and a hostile creature before and after. */
export interface Departure {
  readonly feetBefore: number;
  readonly feetAfter: number;
  /** Whether the creature that moves has taken the Disengage action this turn. */
  readonly disengaged: boolean;
  /** Whether it walks in its own turn; a creature the game master puts somewhere out of it is not walking. */
  readonly walking: boolean;
}

/** What a hostile creature needs to answer a step with an attack: its first melee attack, its reaction and its eyes. */
export interface Reactor {
  /** The reach of its first melee attack, or null when it has none. */
  readonly reachFeet: number | null;
  readonly allowance: TurnAllowance;
  readonly reactionUsed: boolean;
  /** Whether it keeps its reaction for something else. */
  readonly holding: boolean;
  /** Whether it sees the creature that moves. */
  readonly seesMover: boolean;
}

export type AttackOutcome = 'critical' | 'hit' | 'miss';

export interface SaveMode {
  readonly mode: AttackMode['mode'];
  readonly autoFail: boolean;
  /** What is added to the d20, zero or negative. */
  readonly penalty: number;
}

/** The damage types a creature is immune, resistant or vulnerable to. */
export interface Defences {
  readonly immunities: readonly string[];
  readonly resistances: readonly string[];
  readonly vulnerabilities: readonly string[];
}

/**
 * `up` is on its feet; `dying` is a character at 0 hit points rolling death saves; `stable` is one
 * that is unconscious but no longer rolls; `down` is a creature that is not a character, fallen at
 * 0 hit points; `dead` is gone for good.
 */
export type VitalStatus = 'up' | 'dying' | 'stable' | 'down' | 'dead';

export interface Vital {
  readonly hitPoints: number;
  readonly temporaryHitPoints: number;
  readonly deathSuccesses: number;
  readonly deathFailures: number;
  readonly status: VitalStatus;
}

export interface DamageContext {
  readonly crit: boolean;
  readonly isCharacter: boolean;
  readonly maxHitPoints: number;
}

/**
 * How a profile plays a fight: the initiative order, what a turn allows, how an attack or a save is
 * rolled and how the hit points change. It must be pure and deterministic and work in feet; the dice
 * are rolled by the caller, so what is random is given to it.
 */
export interface CombatPolicy {
  /** The conditions that end with the fight, for whoever is not unconscious. */
  readonly fightConditions: readonly string[];
  /** The dice notation of an initiative roll. */
  initiativeSpec(modifier: number, options: { readonly surprised: boolean }): string;
  /** The slots from the highest initiative to the lowest, leaving the entries as they are. */
  order<T extends InitiativeEntry>(entries: readonly T[]): T[];
  allowance(combatant: Combatant, state: CombatState): TurnAllowance;
  attackMode(attacker: CombatState, target: CombatState, situation: AttackSituation): AttackMode;
  /**
   * Whether a step provokes an opportunity attack from a hostile creature: it leaves the reach of the first melee
   * attack of the one that reacts, which can act, has its reaction free and does not hold it, and sees the one that moves.
   * Moving inside its reach provokes nothing, nor does a creature that disengaged or one that is not walking.
   */
  provokes(departure: Departure, reactor: Reactor): boolean;
  /** Whether an attack roll hits, from its natural d20 and its total with everything added. */
  attackOutcome(
    natural: number,
    total: number,
    armorClass: number,
    autoCrit: boolean,
  ): AttackOutcome;
  saveMode(target: CombatState, abilityId: AbilityId, conditionId?: string | null): SaveMode;
  /** Whether a saving throw meets the difficulty class. */
  savePasses(total: number, dc: number, mode: SaveMode): boolean;
  /** The difficulty of keeping the concentration on a spell after a blow of that much damage. */
  concentrationDc(damage: number): number;
  afterDefences(amount: number, damageTypeId: string, defences: Defences): number;
  onDamage(vital: Vital, amount: number, context: DamageContext): Vital;
  /** The result of a death saving throw; a vital that is not dying is not changed. */
  deathSave(vital: Vital, total: number, natural: number): Vital;
  onHeal(vital: Vital, amount: number, maxHitPoints: number): Vital;
}
