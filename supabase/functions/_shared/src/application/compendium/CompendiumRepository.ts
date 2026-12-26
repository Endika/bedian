// Generated from src/application/compendium/CompendiumRepository.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  Ability,
  Armor,
  Background,
  CharacterClass,
  Condition,
  CreatureSize,
  CreatureType,
  Currency,
  DamageType,
  Feat,
  Item,
  ItemCategory,
  Language,
  MagicItem,
  MagicItemCategory,
  MagicItemRarityInfo,
  Monster,
  MonsterIndexEntry,
  Poison,
  PoisonType,
  RuleEntry,
  RuleSection,
  RuleTerm,
  Sense,
  Skill,
  Species,
  SpeedMode,
  Spell,
  SpellSchoolInfo,
  Weapon,
} from '../../domain/rules/RuleProfile.ts';
import type { CategoryId } from './categories.ts';

export type CompendiumCounts = Readonly<Record<CategoryId, number>>;

export interface Lookups {
  readonly abilities: readonly Ability[];
  readonly skills: readonly Skill[];
  readonly languages: readonly Language[];
  readonly damageTypes: readonly DamageType[];
  readonly conditions: readonly Condition[];
  readonly senses: readonly Sense[];
  readonly speedModes: readonly SpeedMode[];
  readonly creatureTypes: readonly CreatureType[];
  readonly creatureSizes: readonly CreatureSize[];
}

export type Terms = Pick<
  Lookups,
  'damageTypes' | 'conditions' | 'senses' | 'speedModes' | 'creatureTypes' | 'creatureSizes'
>;

export interface SpellBook {
  readonly spells: readonly Spell[];
  readonly schools: readonly SpellSchoolInfo[];
  readonly classes: readonly { readonly id: string; readonly name: string }[];
}

export interface MonsterBook {
  readonly entries: readonly MonsterIndexEntry[];
  readonly types: readonly CreatureType[];
  readonly sizes: readonly CreatureSize[];
}

export interface MagicItemBook {
  readonly items: readonly MagicItem[];
  readonly categories: readonly MagicItemCategory[];
  readonly rarities: readonly MagicItemRarityInfo[];
}

export interface EquipmentBook {
  readonly items: readonly Item[];
  readonly weapons: readonly Weapon[];
  readonly armors: readonly Armor[];
  readonly categories: readonly ItemCategory[];
  readonly properties: readonly RuleTerm[];
  readonly masteries: readonly RuleTerm[];
  readonly poisons: readonly Poison[];
  readonly poisonTypes: readonly PoisonType[];
  readonly currencies: readonly Currency[];
  readonly damageTypes: readonly DamageType[];
}

export interface ClassBook {
  readonly classes: readonly CharacterClass[];
  /** Indexed by level - 1. */
  readonly proficiencyBonusByLevel: readonly number[];
}

export interface RuleBook {
  readonly entries: readonly RuleEntry[];
  readonly sections: readonly RuleSection[];
}

/** Each method loads only what its page needs; a failed load can be retried. */
export interface CompendiumRepository {
  counts(): CompendiumCounts;
  lookups(): Promise<Lookups>;
  abilities(): Promise<Lookups['abilities']>;
  skills(): Promise<Lookups['skills']>;
  terms(): Promise<Terms>;
  spells(): Promise<SpellBook>;
  monsters(): Promise<MonsterBook>;
  monster(id: string): Promise<Monster | null>;
  magicItems(): Promise<MagicItemBook>;
  equipment(): Promise<EquipmentBook>;
  classes(): Promise<ClassBook>;
  species(): Promise<readonly Species[]>;
  backgrounds(): Promise<readonly Background[]>;
  feats(): Promise<readonly Feat[]>;
  rules(): Promise<RuleBook>;
}
