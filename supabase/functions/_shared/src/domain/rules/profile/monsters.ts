// Generated from src/domain/rules/profile/monsters.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

export interface CreatureType {
  readonly id: string;
  readonly name: string;
}

export interface CreatureSize {
  readonly id: string;
  readonly name: string;
}

export interface SpeedMode {
  readonly id: string;
  readonly name: string;
}

export interface Sense {
  readonly id: string;
  readonly name: string;
}

/** A damage type, or the SRD's note instead. */
export type MonsterDamageModifier = { readonly damageTypeId: string } | { readonly note: string };

export interface MonsterConditionImmunity {
  readonly conditionId: string;
  /** Such as an exception; null for none. */
  readonly note: string | null;
}

/** In metres. */
export interface MonsterSpeed {
  readonly modeId: string;
  readonly metres: number;
  /** Can hover. */
  readonly hover: boolean;
  /** When only had in some form, in Spanish. */
  readonly note: string | null;
}

export interface MonsterSense {
  readonly senseId: string;
  readonly metres: number;
}

/** As the stat block prints them. */
export interface MonsterAbility {
  readonly abilityId: AbilityId;
  readonly score: number;
  readonly modifier: number;
  readonly save: number;
}

export interface MonsterSkill {
  readonly skillId: string;
  readonly bonus: number;
}

export interface MonsterLanguages {
  /** Those the text names, in order. */
  readonly languageIds: readonly string[];
  /** With telepathy and limits on speech. */
  readonly description: string;
}

/** `rating` as a number: 1/8 is 0.125. */
export interface MonsterChallenge {
  readonly rating: number;
  readonly xp: number;
  readonly xpInLair: number | null;
}

/** `dice` is a roll such as "2d6+3" or a fixed amount such as "5". */
export interface MonsterDamage {
  readonly dice: string;
  readonly damageTypeId: string;
}

/** Read from the text: metres, and only the damage every hit does, not conditional extras. */
export interface MonsterAttack {
  readonly range: 'melee' | 'ranged' | 'both';
  readonly bonus: number;
  /** Set when it reaches in melee. */
  readonly reachMetres: number | null;
  /** Set for ranged attacks. */
  readonly normalMetres: number | null;
  readonly longMetres: number | null;
  /** Empty when a hit does no damage of its own. */
  readonly damage: readonly MonsterDamage[];
}

/** Read from the text. */
export interface MonsterSave {
  readonly abilityId: AbilityId;
  readonly dc: number;
  /** On a failure; empty when it has other effects. */
  readonly damage: readonly MonsterDamage[];
  readonly halfOnSuccess: boolean;
}

/** `attack` and `save` are what the text states; the text always stays. */
export interface MonsterEntry {
  readonly name: string;
  /** One paragraph or list item per line. */
  readonly description: string;
  readonly attack: MonsterAttack | null;
  readonly save: MonsterSave | null;
}

export interface MonsterLegendaryActions {
  /** Uses and rules that open the section. */
  readonly description: string;
  readonly actions: readonly MonsterEntry[];
}

export interface Monster {
  readonly id: string;
  readonly name: string;
  /** Two when the monster is one or the other. */
  readonly sizes: readonly string[];
  readonly type: string;
  /** For a swarm, the size of its creatures. */
  readonly swarmSize: string | null;
  /** In Spanish. */
  readonly tags: readonly string[];
  /** In Spanish, as the SRD writes it: "legal malvado", "sin alineamiento". */
  readonly alignment: string;
  readonly armorClass: number;
  readonly initiative: { readonly modifier: number; readonly score: number };
  readonly hitPoints: { readonly average: number; readonly formula: string };
  readonly speeds: readonly MonsterSpeed[];
  /** In the profile's order. */
  readonly abilities: readonly MonsterAbility[];
  readonly skills: readonly MonsterSkill[];
  readonly damageVulnerabilities: readonly MonsterDamageModifier[];
  readonly damageResistances: readonly MonsterDamageModifier[];
  readonly damageImmunities: readonly MonsterDamageModifier[];
  readonly conditionImmunities: readonly MonsterConditionImmunity[];
  readonly gear: readonly string[];
  readonly senses: readonly MonsterSense[];
  /** In Spanish. */
  readonly sensesNote: string | null;
  readonly passivePerception: number;
  readonly languages: MonsterLanguages;
  readonly challenge: MonsterChallenge;
  readonly proficiencyBonus: number;
  readonly traits: readonly MonsterEntry[];
  readonly actions: readonly MonsterEntry[];
  /** Of Multiattack; 1 when it has none or the text does not count them. */
  readonly attacksPerAction: number;
  readonly bonusActions: readonly MonsterEntry[];
  readonly reactions: readonly MonsterEntry[];
  readonly legendaryActions: MonsterLegendaryActions | null;
}

export interface MonsterIndexEntry {
  readonly id: string;
  readonly name: string;
  readonly challengeRating: number;
  readonly type: string;
  readonly sizes: readonly string[];
  readonly swarmSize: string | null;
}
