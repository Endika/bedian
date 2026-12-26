// Generated from src/domain/combat/CombatBrief.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenSide } from '../board/GridMap.ts';
import type { FeatureLeft } from '../character/ClassFeatures.ts';

export type TurnResources = {
  movementFeet: number;
  movementLeftFeet: number;
  action: boolean;
  bonus: boolean;
  reaction: boolean;
  holdReaction?: boolean;
  /** Creatures the person sees that would attack this one if it walked out of their reach. */
  threats?: { tokenId: string; reachFeet: number }[];
  attacksLeft: number;
  features?: readonly FeatureLeft[];
};

/** `name` is null for a slot the reader does not see. */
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

export type BriefSight = { tokenId: string; name: string; feet: number };

export type BriefCreature = {
  tokenId: string;
  name: string;
  /** Null when the reader may not know the numbers. */
  hitPoints: { current: number; max: number } | null;
  armorClass: number | null;
  conditions: readonly string[];
  resources: TurnResources | null;
  /** What a cleric's Divine Spark rolls. */
  divineSpark?: string;
  attacks: readonly BriefAttack[];
  saves: readonly BriefSave[];
  sees: readonly BriefSight[];
};

/** Written by the server for one reader and no other. */
export type CombatBrief = {
  round: number;
  slots: readonly BriefSlot[];
  creatures: readonly BriefCreature[];
};
