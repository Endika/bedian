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

/** `unarmored-defense` is the one of a class. */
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

export interface FeatSpellcastingStats extends InnateSpellcastingStats {
  readonly featId: string;
  readonly listClassId: string;
}

/** Back after a short rest too. */
export interface PactMagicStats {
  readonly slotLevel: number;
  readonly slots: number;
}

/** `against` is null for any creature. */
export interface ExtraDamageStats {
  readonly dice: string;
  readonly damageTypeId: string;
  readonly against: HomebrewFoe | null;
}

/** Distances in feet. */
export interface WeaponAttackStats {
  readonly weaponId: string;
  readonly name: string;
  readonly bonus: number;
  readonly damage: string;
  readonly damageTypeId: string;
  readonly ranged: boolean;
  readonly byStrength: boolean;
  /** Whether a Sneak Attack is made with it: finesse or ranged. */
  readonly sneaky: boolean;
  /** Null for a ranged weapon. */
  readonly reachFeet: number | null;
  readonly normalFeet: number | null;
  readonly longFeet: number | null;
  readonly light: boolean;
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
  /** Always true without armor; a shield only affects the armor class. */
  readonly armorTrained: boolean;
  /** Untrained armor stops spellcasting. */
  readonly spellcastingBlocked: boolean;
  readonly maxHitPoints: number;
  readonly initiative: number;
  /** In metres. */
  readonly speed: number;
  readonly weaponAttacks: readonly WeaponAttackStats[];
  readonly attacksPerAction: number;
  readonly spellcasting: readonly SpellcastingStats[];
  /** By spell level - 1, nine entries, shared by the classes that cast with the same slots. */
  readonly spellSlots: readonly number[];
  readonly pactMagic: PactMagicStats | null;
  /** Only when the species picked the ability. */
  readonly innateSpellcasting: InnateSpellcastingStats | null;
  /** One per feat that gave spells (Magic Initiate). */
  readonly featSpellcasting: readonly FeatSpellcastingStats[];
}
