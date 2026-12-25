// Generated from src/domain/character/DerivedStats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from '../rules/RuleProfile.ts';
import type { HomebrewFoe } from './Homebrew.ts';

export interface AbilityStats {
  readonly id: AbilityId;
  readonly score: number;
  readonly modifier: number;
}

export interface SavingThrowStats {
  readonly abilityId: AbilityId;
  readonly proficient: boolean;
  readonly bonus: number;
}

/** `half` is half the proficiency bonus, as Jack of All Trades gives. */
export type SkillProficiency = 'none' | 'half' | 'proficient' | 'expertise';

export interface SkillStats {
  readonly skillId: string;
  readonly abilityId: AbilityId;
  readonly proficiency: SkillProficiency;
  readonly bonus: number;
}

/** Where the armor class comes from: worn armor, no armor at all, or the defense of a class. */
export type ArmorClassSource = 'armor' | 'unarmored' | 'unarmored-defense';

export interface ArmorClassStats {
  readonly value: number;
  readonly source: ArmorClassSource;
}

export interface SpellcastingStats {
  readonly classId: string;
  readonly abilityId: AbilityId;
  readonly saveDc: number;
  readonly attackBonus: number;
  readonly cantripsKnown: number;
  readonly spellsPrepared: number;
}

export type InnateSpellcastingStats = Pick<
  SpellcastingStats,
  'abilityId' | 'saveDc' | 'attackBonus'
>;

/** The spells a feat gave, with the ability they are cast with. */
export interface FeatSpellcastingStats extends InnateSpellcastingStats {
  readonly featId: string;
  readonly listClassId: string;
}

/** The slots of Pact Magic: all of one level, and back after a short rest. */
export interface PactMagicStats {
  readonly slotLevel: number;
  readonly slots: number;
}

/** Damage an attack does on top of its own; `against` is null when it is for any creature. */
export interface ExtraDamageStats {
  readonly dice: string;
  readonly damageTypeId: string;
  readonly against: HomebrewFoe | null;
}

/** An attack the character can make with a weapon it holds, or with its body; distances are in feet. */
export interface WeaponAttackStats {
  /** The weapon, the homebrew item made from one, or `unarmed-strike` for the attack without one. */
  readonly weaponId: string;
  readonly name: string;
  /** What the attack roll adds. */
  readonly bonus: number;
  /** The dice and what the damage roll adds, as in `1d8+3`. */
  readonly damage: string;
  readonly damageTypeId: string;
  readonly ranged: boolean;
  /** Whether it is Strength that it hits with. */
  readonly byStrength: boolean;
  /** Whether a Sneak Attack is made with it: a finesse or a ranged weapon. */
  readonly sneaky: boolean;
  /** The reach of a melee attack; null for a ranged weapon. */
  readonly reachFeet: number | null;
  /** The range at which the weapon is shot or thrown; null when it is neither. */
  readonly normalFeet: number | null;
  readonly longFeet: number | null;
  readonly light: boolean;
  /** Only for a homebrew weapon that does any. */
  readonly extraDamage?: readonly ExtraDamageStats[];
}

export interface DerivedStats {
  readonly totalLevel: number;
  readonly proficiencyBonus: number;
  readonly abilities: readonly AbilityStats[];
  readonly savingThrows: readonly SavingThrowStats[];
  readonly skills: readonly SkillStats[];
  readonly passivePerception: number;
  readonly armorClass: ArmorClassStats;
  /** Whether the character is trained with the armor it wears (always true without armor); a shield only affects the armor class. */
  readonly armorTrained: boolean;
  /** Untrained armor stops spellcasting. */
  readonly spellcastingBlocked: boolean;
  readonly maxHitPoints: number;
  readonly initiative: number;
  /** In metres. */
  readonly speed: number;
  /** One for each weapon equipped, and the unarmed strike last. */
  readonly weaponAttacks: readonly WeaponAttackStats[];
  /** The attacks of the Attack action. */
  readonly attacksPerAction: number;
  readonly spellcasting: readonly SpellcastingStats[];
  /** Slots by spell level - 1, nine entries, shared by the classes that cast with the same slots. */
  readonly spellSlots: readonly number[];
  readonly pactMagic: PactMagicStats | null;
  /** The spells of the species, when it picked the ability they use. */
  readonly innateSpellcasting: InnateSpellcastingStats | null;
  /** One for each feat that gave spells (Magic Initiate), by the ability picked for it. */
  readonly featSpellcasting: readonly FeatSpellcastingStats[];
}
