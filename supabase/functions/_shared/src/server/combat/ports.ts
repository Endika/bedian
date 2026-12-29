// Generated from src/server/combat/ports.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { GmMode } from '../../domain/campaign/tableSettings.ts';
import type { ClassFeature } from '../../domain/character/ClassFeatures.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import type { Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import type { EventActor } from '../gamelog/ports.ts';
import type { Aftermath } from './aftermath.ts';
import type { LastingEffect } from './lastingEffects.ts';

export type Controller = 'gm' | 'player' | 'companion';

export type CombatCampaign = {
  /** The owner rolls every combat die, so a retried action meets the same rolls. */
  ownerId: string;
  profileId: string;
  gmMode: GmMode;
  activeBoardId: string | null;
};

/** Kept until its next turn begins. */
export type TurnMark =
  'sneak-attack' | 'reckless' | 'flurry' | 'added-blow' | 'slot' | 'melee' | 'crit' | HitMark;

/** A blow of the turn hurt that token. */
export type HitMark = `hit-${string}`;

const HIT = 'hit-';

export const hitMark = (tokenId: string): HitMark => `${HIT}${tokenId}`;

/** Once for each blow, in order. */
export const hitIn = ({ marks }: Pick<CombatantRow, 'marks'>): string[] =>
  marks.flatMap((mark) => (mark.startsWith(HIT) ? [mark.slice(HIT.length)] : []));

/** Of the last blow of the turn, when a melee weapon or a bare hand landed it. */
export function lastMeleeHit({
  marks,
}: Pick<CombatantRow, 'marks'>): { tokenId: string; crit: boolean } | null {
  const tokenId = hitIn({ marks }).at(-1);
  if (tokenId === undefined) return null;
  const since = marks.slice(marks.lastIndexOf(hitMark(tokenId)));
  return since.includes('melee') ? { tokenId, crit: since.includes('crit') } : null;
}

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
  /** Action Surge, once a turn at most. */
  surged: boolean;
  marks: readonly TurnMark[];
  /** No opportunity attack while held. */
  holdReaction: boolean;
  /** The round it fell in its own turn: that turn's end rolls no death save. */
  fellRound: number | null;
  aftermath: readonly Aftermath[];
};

export type StoredCombat = {
  id: string;
  campaignId: string;
  boardId: string;
  round: number;
  position: number;
  version: number;
  combatants: CombatantRow[];
};

export type NewCombatant = Pick<
  CombatantRow,
  'tokenId' | 'position' | 'initiative' | 'initiativeBonus' | 'surprised' | 'controller' | 'seatId'
>;

/** `body` is snake case, as the record keeps it, and the database checks it. */
export type CombatEvent = {
  actor: EventActor;
  kind: 'combat' | 'combat_roll' | 'combat_effect' | 'combat_area' | 'award';
  visibility: 'all' | 'gm';
  body: Readonly<Record<string, unknown>>;
};

/** A key left out stays as it is. */
export type TokenChange = {
  id: string;
  hpCurrent?: number;
  conditions?: readonly string[];
  exhaustion?: number;
  deathSuccesses?: number;
  deathFailures?: number;
  stable?: boolean;
  /** Where it was pushed. */
  to?: Cell;
  /** Told, not written. */
  blows?: readonly number[];
};

/** Counters add, flags are set and never cleared, keys left out stay. */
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
  /** Gives the action and its attacks back. */
  surged?: true;
  /** Added to the existing ones. */
  marks?: readonly TurnMark[];
  /** In place of the one before. */
  aftermath?: readonly Aftermath[];
};

/** A key left out stays as it is. */
export type SheetChange = {
  characterId: string;
  current?: number;
  temporary?: number;
  /** One unless `uses` says more, up to `max` between rests. */
  use?: { counterId: string; max: number; uses?: number };
  /** One more spent of that pool, `was` before; `stale` when it no longer is. */
  slot?: { key: string; was: number };
  /** Replaces the spell concentrated on before; `lasting` is what it does turn after turn. */
  concentration?: { spellId: string; level: number; lasting?: LastingEffect };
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
  /** Null when it has none. */
  current(campaignId: string): Promise<StoredCombat | null>;
  begin(input: {
    combatId: string;
    campaignId: string;
    boardId: string;
    combatants: readonly NewCombatant[];
    events: readonly CombatEvent[];
    startedBy: string | null;
  }): Promise<BeginResult>;
  /** Once per `requestKey`, the key of the first line. */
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
  /** False if it was not in the order. */
  holdReaction(combatId: string, tokenId: string, hold: boolean): Promise<boolean>;
  /** True when the action was done. */
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /** Once per `requestKey`; refused if a combat has begun. */
  applyOutside(input: {
    campaignId: string;
    boardId: string;
    boardVersion: number;
    requestKey: string;
    tokens: readonly TokenChange[];
    sheets: readonly SheetChange[];
    events: readonly CombatEvent[];
  }): Promise<ApplyOutsideResult>;
  /** `combatants` is the whole new order; the current slot keeps the turn. */
  join(input: {
    combatId: string;
    round: number;
    position: number;
    combatants: readonly NewCombatant[];
    events: readonly CombatEvent[];
  }): Promise<JoinResult>;
  /** Only if the turn is still that one. */
  advance(input: {
    combatId: string;
    round: number;
    position: number;
    nextRound: number;
    nextPosition: number;
    events: readonly CombatEvent[];
  }): Promise<AdvanceResult>;
  /** False if it had already ended. */
  finish(
    combatId: string,
    events: readonly CombatEvent[],
    ended: readonly string[],
  ): Promise<boolean>;
};

/** `dice` is a notation like `2d6+3` or a fixed number. */
export type DamageRoll = { dice: string; damageTypeId: string };

/** The only creature type it hurts; without it, all. */
export type AttackDamage = DamageRoll & { against?: string };

/** Distances in feet; `null` is a reach it lacks. */
export type FighterAttack = {
  /** An `entry` of a stat block, by name, or a `weapon` of a sheet, by id. */
  source: 'entry' | 'weapon';
  id: string;
  name: string;
  bonus: number;
  reachFeet: number | null;
  normalFeet: number | null;
  longFeet: number | null;
  /** One roll each. */
  damage: readonly AttackDamage[];
  byStrength?: boolean;
  /** Usable for a Sneak Attack. */
  sneaky?: boolean;
};

/** What a plain token lacks is left out. */
export type FighterSave = {
  id: string;
  name: string;
  abilityId: AbilityId;
  dc: number;
  /** Empty when a failure has other effects. */
  damage: readonly DamageRoll[];
  halfOnSuccess: boolean;
  /** For a save made up on the spot. */
  conditionId?: string | null;
};

export type Fighter = {
  /** `spent` counts what was used of each counter. */
  features?: readonly (ClassFeature & { spent: number })[];
  /** Modifier included; the game master applies it. */
  divineSpark?: string | undefined;
  initiativeModifier: number;
  attacksPerAction: number;
  armorClass?: number;
  attacks?: readonly FighterAttack[];
  sneakAttack?: string | undefined;
  /** A missing ability adds nothing. */
  saveBonuses?: Readonly<Record<string, number>>;
  /** Abilities. */
  saveAdvantages?: readonly string[];
  /** Whatever the ability. */
  conditionSaveAdvantages?: readonly string[];
  /** On the d20 of attacks and saves. */
  rerollsOnes?: boolean;
  /** Can still be left at 1 instead of 0. */
  endures?: boolean;
  saves?: readonly FighterSave[];
  defences?: Defences;
  creatureTypeId?: string;
  /** Only the sheet holds them. */
  temporaryHitPoints?: number;
  curse?: Curse;
};

/** Added to every hit on those creatures while a spell is kept up. */
export type Curse = { targetIds: readonly string[]; damage: DamageRoll };

/** Why a character cannot cast a spell now; `not_direct` when the server does not roll that one. */
export type CastError =
  | 'spell_not_ready'
  | 'not_direct'
  | 'no_metamagic'
  | 'no_slots_left'
  | 'armor_blocks'
  | 'no_slot_needed'
  | 'combat_first';

/** The spells of a character, as its sheet lets it cast them now. */
export type Casters = {
  ready(
    campaignId: string,
    characterId: string,
    spell: { spellId: string; level?: number | undefined; metamagic?: string | undefined },
  ): Promise<{ ok: true; spell: DirectSpell } | { ok: false; error: CastError | 'unavailable' }>;
};

export type FightTable = { campaignId: string; profileId: string };

export type Fighters = {
  /** A token that is neither sheet nor stat block is a plain one. */
  of(table: FightTable, tokens: readonly BoardToken[]): Promise<ReadonlyMap<string, Fighter>>;
};

export type CastSeat = { seatId: string; ai: boolean };

export type CastSeats = {
  /** Characters cast in no seat are left out. */
  of(campaignId: string, characterIds: readonly string[]): Promise<ReadonlyMap<string, CastSeat>>;
};
