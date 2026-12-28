// Generated from src/domain/rules/profile/magic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId } from './basics.ts';

export type SpellSchool =
  | 'abjuration'
  | 'conjuration'
  | 'divination'
  | 'enchantment'
  | 'evocation'
  | 'illusion'
  | 'necromancy'
  | 'transmutation';

export interface SpellSchoolInfo {
  readonly id: SpellSchool;
  readonly name: string;
}

export type SpellLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface SpellComponents {
  readonly verbal: boolean;
  readonly somatic: boolean;
  readonly material: string | null;
}

/** `more` is added by each slot level above the spell's, or at levels 5, 11 and 17 for a cantrip. */
export interface SpellDice {
  readonly count: number;
  readonly die: number;
  readonly plus?: number;
  readonly more?: number;
}

/** Creatures, rays or darts, which may share a creature unless it heals; `more` as in the dice. */
export interface SpellTargets {
  readonly count: number;
  readonly more?: number;
}

export interface SpellArea {
  readonly shape: 'sphere' | 'cone' | 'line' | 'cube';
  readonly feet: number;
}

interface AimedSpell {
  /** 0 for an area that starts at its caster. */
  readonly rangeFeet: number;
  readonly dice: SpellDice;
  /** One when left out. */
  readonly targets?: SpellTargets;
  /** What doing it again takes, in each turn while its caster keeps it up. */
  readonly again?: 'action' | 'bonus';
  /** What whom it hurts, or fails its save, suffers again at that edge of its next turns: once, or until that save ends it. */
  readonly later?: {
    readonly dice: SpellDice;
    readonly when: 'start' | 'end';
    readonly until?: AbilityId;
  };
}

/** What the server rolls for a spell; anything else its text does is left to the game master. */
export type SpellEffect =
  | (AimedSpell & {
      readonly kind: 'attack';
      readonly melee?: boolean;
      /** That of the spellcasting ability, to the damage. */
      readonly addsModifier?: boolean;
      /** Half of its damage, and nothing later. */
      readonly halfOnMiss?: boolean;
      /** Its caster recovers half of the damage. */
      readonly drains?: boolean;
      /** Casting it hits nobody yet: that is for doing it again. */
      readonly readies?: boolean;
      /** Cast long before: hurling it is what takes the action. */
      readonly hurled?: boolean;
      readonly damageTypeId: string;
      /** Its caster may choose any of these instead. */
      readonly orTypeIds?: readonly string[];
      /** Each die that shows its highest adds another, as many as the modifier of the spellcasting ability. */
      readonly explodes?: boolean;
      /** Two equal dice send it on to another foe that near, once for each level of the slot. */
      readonly leapFeet?: number;
      /** Hit or miss, for whom it was aimed at and whoever is around. */
      readonly also?: {
        readonly dice: SpellDice;
        readonly damageTypeId: string;
        readonly abilityId: AbilityId;
        readonly aroundFeet: number;
      };
    })
  | (AimedSpell & { readonly kind: 'sure'; readonly damageTypeId: string })
  /** Added to the last blow of the turn that landed with a melee weapon or a bare hand. */
  | (AimedSpell & {
      readonly kind: 'smite';
      readonly damageTypeId: string;
      /** More dice against those creatures. */
      readonly against?: { readonly creatureTypeIds: readonly string[]; readonly count: number };
    })
  /** Whoever took the last blow of a weapon saves or is held, and harmed as each of its turns begins; the big ones save better. */
  | (AimedSpell & {
      readonly kind: 'snare';
      readonly abilityId: AbilityId;
      readonly damageTypeId: string;
      readonly conditionId: string;
    })
  /** Adds the modifier of the spellcasting ability. */
  | (AimedSpell & {
      readonly kind: 'heal';
      /** As many points as its `count`, with neither dice nor modifier. */
      readonly fixed?: boolean;
      /** Conditions that it ends too. */
      readonly cures?: readonly string[];
    })
  | (AimedSpell & {
      readonly kind: 'save';
      readonly abilityId: AbilityId;
      readonly damageTypeId: string;
      readonly halfOnSuccess: boolean;
      /** Damage of another kind, with the same save. */
      readonly also?: { readonly dice: SpellDice; readonly damageTypeId: string };
      readonly area?: SpellArea;
      /** Given by a failure. */
      readonly conditionId?: string;
      /** The edge of a turn at which it does it again to whoever is in its area. */
      readonly lasts?: 'start' | 'end';
      /** It takes up a free cell, where it harms nobody as it is cast, and what it does again reaches that far. */
      readonly nearFeet?: number;
      /** How far from the first of its targets the others may be. */
      readonly leapFeet?: number;
    })
  /** Adds its dice to every hit of its caster on that creature; moved to another once it has fallen. */
  | (AimedSpell & { readonly kind: 'curse'; readonly damageTypeId: string })
  /** Goes with its caster and does nothing until a turn ends near it. */
  | (AimedSpell & {
      readonly kind: 'aura';
      readonly aroundFeet: number;
      readonly abilityId: AbilityId;
      readonly damageTypeId: string;
      readonly halfOnSuccess: boolean;
      readonly lasts: 'start' | 'end';
    });

/** Times, ranges and durations are Spanish text, distances in metres. */
export interface Spell {
  readonly id: string;
  readonly name: string;
  readonly level: SpellLevel;
  readonly school: SpellSchool;
  readonly classes: readonly string[];
  /** Without the ritual option, which is `ritual`. */
  readonly castingTime: string;
  readonly range: string;
  readonly components: SpellComponents;
  readonly duration: string;
  readonly concentration: boolean;
  readonly ritual: boolean;
  readonly description: string;
  /** Cantrip upgrade or higher-slot effect; null for none. */
  readonly higherLevel: string | null;
  /** Only for the spells the server resolves whole. */
  readonly effect?: SpellEffect;
}

export type MagicItemCategoryId =
  'armor' | 'weapon' | 'potion' | 'ring' | 'rod' | 'scroll' | 'staff' | 'wand' | 'wondrous-item';

export interface MagicItemCategory {
  readonly id: MagicItemCategoryId;
  readonly name: string;
}

/** `varies` has several rarities, in `variants` or a table in its text. */
export type MagicItemRarity =
  'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact' | 'varies';

export interface MagicItemRarityInfo {
  readonly id: MagicItemRarity;
  readonly name: string;
}

export interface MagicItemVariant {
  readonly id: string;
  readonly name: string;
  readonly rarity: Exclude<MagicItemRarity, 'varies'>;
}

/** As items of the profile or a text such as "any sword". */
export interface MagicItemBase {
  /** Empty when it can be a whole category, said in `description`. */
  readonly itemIds: readonly string[];
  readonly description: string | null;
}

/** `restriction` says who may attune (e.g. "un mago"); null for anyone. */
export interface Attunement {
  readonly restriction: string | null;
}

export interface MagicItem {
  readonly id: string;
  readonly name: string;
  readonly category: MagicItemCategoryId;
  readonly rarity: MagicItemRarity;
  readonly variants: readonly MagicItemVariant[];
  readonly attunement: Attunement | null;
  /** Only armor and weapons have it. */
  readonly base: MagicItemBase | null;
  /** One paragraph or table row per line. */
  readonly description: string;
}
