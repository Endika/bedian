// Generated from src/domain/mechanics/CombatPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';

/** At a tie the party goes before the foes. */
export type InitiativeSide = 'party' | 'foe';

/**
 * Identical creatures roll once and share a slot. `tiebreak` is drawn at random by the caller, for
 * when everything else ties.
 */
export interface InitiativeEntry {
  readonly ids: readonly string[];
  readonly initiative: number;
  readonly modifier: number;
  readonly side: InitiativeSide;
  readonly tiebreak: number;
}

export interface CombatState {
  readonly conditions: readonly string[];
  /** 0 to 6. */
  readonly exhaustion: number;
  readonly dodging: boolean;
  /** Until its next turn: better with its Strength, and easier to hit. */
  readonly reckless?: boolean;
  /** By what it is or wears. */
  readonly saveAdvantages?: readonly string[] | undefined;
  readonly saveDisadvantage?: boolean | undefined;
  /** Whatever the ability. */
  readonly conditionSaveAdvantages?: readonly string[] | undefined;
}

export interface Combatant {
  readonly speedFeet: number;
  readonly attacksPerAction: number;
}

export interface TurnAllowance {
  readonly movementFeet: number;
  readonly dashFeet: number;
  /** 0 when not prone. */
  readonly standUpFeet: number;
  readonly attacksPerAction: number;
  readonly canAct: boolean;
  readonly canReact: boolean;
}

export interface AttackSituation {
  readonly distanceFeet: number;
  readonly ranged: boolean;
  readonly byStrength?: boolean | undefined;
  readonly longRange: boolean;
  /** A hostile creature within 5 feet that can act. */
  readonly hostileAdjacent: boolean;
  /** By what the attack itself is. */
  readonly favoured?: boolean | undefined;
}

export interface AttackMode {
  readonly mode: 'advantage' | 'disadvantage' | 'normal';
  readonly autoCrit: boolean;
  /** Added to the d20, zero or negative. */
  readonly penalty: number;
}

/** With the feet to a hostile creature before and after. */
export interface Departure {
  readonly feetBefore: number;
  readonly feetAfter: number;
  readonly disengaged: boolean;
  /** False for a creature the game master puts somewhere out of its turn. */
  readonly walking: boolean;
}

/** What a hostile needs to answer a step with an opportunity attack. */
export interface Reactor {
  /** Of its first melee attack; null when it has none. */
  readonly reachFeet: number | null;
  readonly allowance: TurnAllowance;
  readonly reactionUsed: boolean;
  /** Keeps its reaction for something else. */
  readonly holding: boolean;
  readonly seesMover: boolean;
}

export type AttackOutcome = 'critical' | 'hit' | 'miss';

export interface SaveMode {
  readonly mode: AttackMode['mode'];
  readonly autoFail: boolean;
  /** Added to the d20, zero or negative. */
  readonly penalty: number;
}

export interface Defences {
  readonly immunities: readonly string[];
  readonly resistances: readonly string[];
  readonly vulnerabilities: readonly string[];
}

/**
 * `dying` and `stable` are characters at 0 hit points, rolling death saves or unconscious without
 * them; `down` is a fallen non-character.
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

/** Must be pure and deterministic and work in feet; the caller rolls the dice. */
export interface CombatPolicy {
  /** They end with the fight for whoever is not unconscious. */
  readonly fightConditions: readonly string[];
  initiativeSpec(modifier: number, options: { readonly surprised: boolean }): string;
  /** Highest initiative first; does not mutate `entries`. */
  order<T extends InitiativeEntry>(entries: readonly T[]): T[];
  allowance(combatant: Combatant, state: CombatState): TurnAllowance;
  attackMode(attacker: CombatState, target: CombatState, situation: AttackSituation): AttackMode;
  /**
   * Only leaving the reach of the first melee attack of a reactor that can act, has its reaction
   * free and unheld, and sees the mover. Moving within reach, disengaged or not walking provokes
   * nothing.
   */
  provokes(departure: Departure, reactor: Reactor): boolean;
  attackOutcome(
    natural: number,
    total: number,
    armorClass: number,
    autoCrit: boolean,
  ): AttackOutcome;
  saveMode(target: CombatState, abilityId: AbilityId, conditionId?: string | null): SaveMode;
  savePasses(total: number, dc: number, mode: SaveMode): boolean;
  /** To keep concentration on a spell after that much damage. */
  concentrationDc(damage: number): number;
  afterDefences(amount: number, damageTypeId: string, defences: Defences): number;
  onDamage(vital: Vital, amount: number, context: DamageContext): Vital;
  /** A vital that is not dying is unchanged. */
  deathSave(vital: Vital, total: number, natural: number): Vital;
  onHeal(vital: Vital, amount: number, maxHitPoints: number): Vital;
}
