// Generated from src/domain/combat/CombatBrief.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenSide } from '../board/GridMap.ts';
import type { FeatureLeft } from '../character/ClassFeatures.ts';

/** What a creature has left of its turn, in feet. */
export type TurnResources = {
  movementFeet: number;
  movementLeftFeet: number;
  /** Whether the action, the bonus action and the reaction are still free. */
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  /** Whether its player keeps the reaction for something else, so that it makes no opportunity attack. */
  holdReaction?: boolean;
  /** The creatures the person sees that would attack this one if it walked out of their reach, and how far each reaches. */
  threats?: { tokenId: string; reachFeet: number }[];
  attacksLeft: number;
  /** What its classes let it do in its turn, with the uses it has left. */
  features?: readonly FeatureLeft[];
};

/** One slot of the order as a reader is told it: `name` is null for a slot it does not see. */
export type BriefSlot = {
  position: number;
  name: string | null;
  side: TokenSide | null;
  count: number;
  current: boolean;
};

export type BriefAttack = {
  source: 'entry' | 'weapon';
  id: string;
  name: string;
  bonus: number;
  reachFeet: number | null;
  normalFeet: number | null;
  longFeet: number | null;
  /** `against` is the only type of creature that part of the damage is for. */
  damage: readonly { dice: string; damageTypeId: string; against?: string }[];
};

export type BriefSave = {
  name: string;
  abilityId: string;
  dc: number;
  damage: readonly { dice: string; damageTypeId: string }[];
  halfOnSuccess: boolean;
};

/** A creature the one in turn can see, and how far it is. */
export type BriefSight = { tokenId: string; name: string; feet: number };

/** A creature of the slot in turn: what its reader may know of it. */
export type BriefCreature = {
  tokenId: string;
  name: string;
  /** Null when the reader may not know the numbers. */
  hitPoints: { current: number; max: number } | null;
  armorClass: number | null;
  conditions: readonly string[];
  resources: TurnResources | null;
  /** What its Divine Spark rolls, for a cleric that has it. */
  divineSpark?: string;
  attacks: readonly BriefAttack[];
  saves: readonly BriefSave[];
  sees: readonly BriefSight[];
};

/** The combat of a table as the model of one reader reads it; the server writes it for that reader and no other. */
export type CombatBrief = {
  round: number;
  slots: readonly BriefSlot[];
  /** The creatures of the slot in turn that the reader may act with or know of. */
  creatures: readonly BriefCreature[];
};
