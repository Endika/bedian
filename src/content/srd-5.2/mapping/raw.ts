/** The parts of the 5e-bits SRD 2024 data that the importer reads. */

export interface RawRef {
  readonly index: string;
  readonly name?: string;
  readonly url?: string;
  readonly note?: string;
}

export interface RawAbility {
  readonly index: string;
}

export interface RawSkill {
  readonly index: string;
  readonly ability_score: RawRef;
}

export interface RawLanguage {
  readonly index: string;
}

export interface RawLevel {
  readonly level: number;
  /** Missing on the levels of a subclass. */
  readonly prof_bonus?: number;
  readonly class: RawRef;
  /** Only on the levels of a subclass. */
  readonly subclass?: RawRef;
  readonly features?: readonly RawRef[];
  readonly class_specific?: Readonly<
    Record<string, number | { readonly dice_count: number; readonly dice_value: number }>
  >;
  readonly spellcasting?: Readonly<Record<string, number>>;
}

export interface RawFeature {
  readonly index: string;
  readonly class: RawRef;
  /** Only on the features of a subclass. */
  readonly subclass?: RawRef;
  /** Its index ends with the class level, as in `barbarian-3`. */
  readonly level: RawRef;
}

export interface RawClass {
  readonly index: string;
  readonly hit_die: number;
  readonly primary_ability: {
    readonly ability_scores?: readonly RawRef[];
    /** The fighter: Strength or Dexterity. */
    readonly ability_score_options?: {
      readonly from: { readonly options: readonly { readonly item: RawRef }[] };
    };
  };
  readonly proficiency_choices: readonly {
    readonly choose: number;
    /** A nested choice has no `item`. */
    readonly from: { readonly options: readonly { readonly item?: RawRef }[] };
  }[];
  readonly proficiencies: readonly RawRef[];
  readonly saving_throws: readonly RawRef[];
  readonly starting_equipment_options: readonly {
    readonly from: { readonly options: readonly RawEquipmentOption[] };
  }[];
  readonly spellcasting?: { readonly spellcasting_ability: RawRef };
  readonly subclasses: readonly RawRef[];
}

export interface RawTrait {
  readonly index: string;
  readonly proficiency_choices?: {
    readonly from: { readonly options: readonly { readonly item: RawRef }[] };
  };
}

export interface RawSpecies {
  readonly index: string;
  readonly size?: string;
  readonly size_options?: {
    readonly from: { readonly options: readonly { readonly size: string }[] };
  };
  readonly speed: number;
  readonly traits: readonly RawRef[];
  readonly subspecies?: readonly RawRef[];
}

export interface RawFeat {
  readonly index: string;
  readonly type: string;
  readonly repeatable?: string;
  readonly prerequisites?: {
    readonly minimum_level?: number;
    readonly feature_named?: string;
  };
  readonly prerequisite_options?: {
    readonly from: {
      readonly options: readonly {
        readonly ability_score: RawRef;
        readonly minimum_score: number;
      }[];
    };
  };
}

export type RawEquipmentOption =
  | {
      readonly option_type: 'counted_reference';
      readonly count: number;
      readonly of: RawRef;
    }
  | { readonly option_type: 'money'; readonly count: number; readonly unit: string }
  | {
      readonly option_type: 'choice';
      readonly choice: {
        readonly choose: number;
        readonly from: { readonly equipment_category: RawRef };
      };
    }
  | { readonly option_type: 'multiple'; readonly items: readonly RawEquipmentOption[] };

export interface RawBackground {
  readonly index: string;
  readonly ability_scores: readonly RawRef[];
  readonly feat: RawRef;
  readonly proficiencies: readonly RawRef[];
  readonly proficiency_choices?: readonly {
    readonly from: { readonly options: readonly { readonly item: RawRef }[] };
  }[];
  readonly equipment_options: readonly {
    readonly from: { readonly options: readonly RawEquipmentOption[] };
  }[];
}

export interface RawDamage {
  readonly damage_dice: string;
  readonly damage_type: RawRef;
}

export interface RawRange {
  readonly normal: number;
  readonly long?: number;
}

export interface RawEquipment {
  readonly index: string;
  readonly equipment_categories: readonly RawRef[];
  readonly cost?: { readonly quantity: number; readonly unit: string };
  readonly weight?: number;
  readonly quantity?: number;
  readonly damage?: RawDamage;
  readonly two_handed_damage?: RawDamage;
  readonly range?: RawRange;
  readonly throw_range?: RawRange;
  readonly properties?: readonly RawRef[];
  readonly mastery?: RawRef;
  readonly ammunition?: RawRef;
  readonly armor_class?: {
    readonly base: number;
    readonly dex_bonus: boolean;
    readonly max_bonus?: number;
  };
  readonly str_minimum?: number;
  readonly stealth_disadvantage?: boolean;
}

export interface RawTerm {
  readonly index: string;
}

export interface RawSpell {
  readonly index: string;
  readonly level: number;
  readonly school: RawRef;
  readonly classes: readonly RawRef[];
  readonly casting_time: string;
  readonly ritual: boolean;
  readonly range: string;
  readonly components: readonly string[];
  readonly duration: string;
  readonly concentration: boolean;
}

export interface RawMagicItem {
  readonly index: string;
  /** Only the versions of an item, such as the +1 armor, which the item itself lists. */
  readonly variant: boolean;
  readonly variants: readonly RawRef[];
  readonly attunement: boolean;
  /** Who may attune to the item, when not anyone. */
  readonly 'limited-to'?: string;
  readonly rarity: { readonly name: string };
  /** The first line is the type, such as "Weapon (Longsword)"; the rest is the text in markdown. */
  readonly desc: readonly string[];
}

export interface RawPoison {
  readonly index: string;
  /** In gold pieces. */
  readonly cost: number;
  readonly type: string;
}

export interface RawMonster {
  readonly index: string;
  /** "Medium", or "Medium or small" for a monster that is one or the other. */
  readonly size: string;
  /** The creature type, or "swarm of tiny beasts" for a swarm. */
  readonly type: string;
  readonly armor_class: readonly { readonly value: number }[];
  readonly hit_points: number;
  readonly hit_points_roll: string;
  /** Distances in feet, and `hover` for a flying speed. */
  readonly speed: Readonly<Record<string, string | boolean>>;
  readonly strength: number;
  readonly dexterity: number;
  readonly constitution: number;
  readonly intelligence: number;
  readonly wisdom: number;
  readonly charisma: number;
  /** The saving throws and skills, as the bonus the stat block gives. */
  readonly proficiencies: readonly {
    readonly value: number;
    readonly proficiency: { readonly index: string };
  }[];
  readonly damage_vulnerabilities: readonly string[];
  readonly damage_resistances: readonly string[];
  readonly damage_immunities: readonly string[];
  readonly condition_immunities: readonly { readonly index: string; readonly note?: string }[];
  /** Distances in feet, and the passive Perception. */
  readonly senses: Readonly<Record<string, string | number>>;
  readonly languages: string;
  readonly challenge_rating: number;
  readonly proficiency_bonus: number;
  readonly xp: number;
  readonly xp_in_lair?: number;
  readonly gear?: string;
}
