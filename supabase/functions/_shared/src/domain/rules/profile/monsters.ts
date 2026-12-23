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

/** A way of moving: walk, burrow, swim, climb or fly. */
export interface SpeedMode {
  readonly id: string;
  readonly name: string;
}

/** A special sense: blindsight, darkvision, tremorsense or truesight. */
export interface Sense {
  readonly id: string;
  readonly name: string;
}

/** A damage resistance, vulnerability or immunity: a type of damage, or a note the SRD gives instead. */
export type MonsterDamageModifier = { readonly damageTypeId: string } | { readonly note: string };

export interface MonsterConditionImmunity {
  readonly conditionId: string;
  /** What limits the immunity, such as an exception; null when there is none. */
  readonly note: string | null;
}

/** Distances are in metres. */
export interface MonsterSpeed {
  readonly modeId: string;
  readonly metres: number;
  /** A flying speed that lets the creature hover. */
  readonly hover: boolean;
  /** When the speed is only had in some form, in Spanish; null otherwise. */
  readonly note: string | null;
}

export interface MonsterSense {
  readonly senseId: string;
  readonly metres: number;
}

/** The modifier and the saving throw bonus, as the stat block prints them. */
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
  /** The languages of the profile that the text names, in order. */
  readonly languageIds: readonly string[];
  /** The line of the stat block, with telepathy and the limits on speech. */
  readonly description: string;
}

/** `rating` is the challenge rating as a number: 1/8 is 0.125. */
export interface MonsterChallenge {
  readonly rating: number;
  readonly xp: number;
  readonly xpInLair: number | null;
}

/** An amount of damage: `dice` is a roll such as "2d6+3", or a fixed amount such as "5". */
export interface MonsterDamage {
  readonly dice: string;
  readonly damageTypeId: string;
}

/**
 * The attack roll of an action, read from its text: distances in metres, and the damage that
 * always comes with a hit (not the extra amounts that depend on a condition).
 */
export interface MonsterAttack {
  readonly range: 'melee' | 'ranged' | 'both';
  readonly bonus: number;
  /** Set when the attack reaches in melee. */
  readonly reachMetres: number | null;
  /** Set when the attack is at range: the normal distance and, if there is one, the long one. */
  readonly normalMetres: number | null;
  readonly longMetres: number | null;
  /** Empty when a hit does no damage of its own. */
  readonly damage: readonly MonsterDamage[];
}

/** The saving throw an entry asks for, read from its text. */
export interface MonsterSave {
  readonly abilityId: AbilityId;
  readonly dc: number;
  /** The damage on a failure; empty when a failure has other effects. */
  readonly damage: readonly MonsterDamage[];
  readonly halfOnSuccess: boolean;
}

/**
 * A trait, action, bonus action, reaction or legendary action, with its text. `attack` and `save`
 * are what the text states when it is an attack roll or a saving throw; the text always stays.
 */
export interface MonsterEntry {
  readonly name: string;
  /** One paragraph or list line per line. */
  readonly description: string;
  readonly attack: MonsterAttack | null;
  readonly save: MonsterSave | null;
}

export interface MonsterLegendaryActions {
  /** The uses and the rules that open the section. */
  readonly description: string;
  readonly actions: readonly MonsterEntry[];
}

export interface Monster {
  readonly id: string;
  readonly name: string;
  /** One size, or two when the monster is one or the other. */
  readonly sizes: readonly string[];
  readonly type: string;
  /** Set for a swarm: the size of the creatures it is made of. */
  readonly swarmSize: string | null;
  /** The descriptive tags after the type, in Spanish. */
  readonly tags: readonly string[];
  /** In Spanish, as the SRD writes it: "legal malvado", "sin alineamiento". */
  readonly alignment: string;
  readonly armorClass: number;
  readonly initiative: { readonly modifier: number; readonly score: number };
  readonly hitPoints: { readonly average: number; readonly formula: string };
  readonly speeds: readonly MonsterSpeed[];
  /** The six abilities, in the order of the profile. */
  readonly abilities: readonly MonsterAbility[];
  readonly skills: readonly MonsterSkill[];
  readonly damageVulnerabilities: readonly MonsterDamageModifier[];
  readonly damageResistances: readonly MonsterDamageModifier[];
  readonly damageImmunities: readonly MonsterDamageModifier[];
  readonly conditionImmunities: readonly MonsterConditionImmunity[];
  readonly gear: readonly string[];
  readonly senses: readonly MonsterSense[];
  /** A remark on the senses in Spanish; null when there is none. */
  readonly sensesNote: string | null;
  readonly passivePerception: number;
  readonly languages: MonsterLanguages;
  readonly challenge: MonsterChallenge;
  readonly proficiencyBonus: number;
  readonly traits: readonly MonsterEntry[];
  readonly actions: readonly MonsterEntry[];
  /** The attacks of its Multiattack action; 1 when it has none or the text does not count them. */
  readonly attacksPerAction: number;
  readonly bonusActions: readonly MonsterEntry[];
  readonly reactions: readonly MonsterEntry[];
  readonly legendaryActions: MonsterLegendaryActions | null;
}

/** What a list of monsters shows without opening their stat blocks. */
export interface MonsterIndexEntry {
  readonly id: string;
  readonly name: string;
  readonly challengeRating: number;
  readonly type: string;
  readonly sizes: readonly string[];
  readonly swarmSize: string | null;
}
