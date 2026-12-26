// Generated from src/domain/character/Homebrew.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, RuleProfile, Spell } from '../rules/RuleProfile.ts';

/** A creature type of the rules, or words that the game master reads. */
export type HomebrewFoe =
  | { readonly kind: 'type'; readonly creatureTypeId: string }
  | { readonly kind: 'words'; readonly text: string };

export type HomebrewRoll =
  | { readonly kind: 'ability'; readonly abilityId: AbilityId }
  | { readonly kind: 'skill'; readonly skillId: string }
  | { readonly kind: 'save'; readonly abilityId: AbilityId };

/** The rules work out every kind but `words`, which the game master reads when it is used. */
export type HomebrewEffect =
  /** Added to attack and damage rolls of the weapon. */
  | { readonly kind: 'attack'; readonly bonus: number }
  | { readonly kind: 'armor-class'; readonly bonus: number }
  | {
      readonly kind: 'damage';
      readonly dice: string;
      /** Null for the damage type of the weapon. */
      readonly damageTypeId: string | null;
      /** Null for any creature. */
      readonly against: HomebrewFoe | null;
    }
  | { readonly kind: 'healing'; readonly dice: string }
  | { readonly kind: 'resistance'; readonly damageTypeId: string }
  | { readonly kind: 'advantage'; readonly on: HomebrewRoll }
  | { readonly kind: 'words'; readonly text: string };

/** With no uses left: a plain one of its base, nothing, or itself again once recharged. */
export type HomebrewSpent = 'plain' | 'gone' | 'recharge';

export type HomebrewUses =
  | { readonly kind: 'always' }
  | { readonly kind: 'daily'; readonly spent: boolean }
  | {
      readonly kind: 'charges';
      readonly maximum: number;
      readonly left: number;
      readonly whenSpent: HomebrewSpent;
    };

/** At a table, or before the character came to Bedian. */
export type HomebrewOrigin =
  | { readonly kind: 'campaign'; readonly campaignId: string; readonly campaignName: string }
  | { readonly kind: 'earlier' };

/** A homebrew goes with the character for good, to any table. */
export interface HomebrewItem {
  readonly id: string;
  readonly name: string;
  readonly baseItemId: string;
  /** Missing for an item. An item and a spell may share their id, as Shield does. */
  readonly baseKind?: 'spell';
  /** Without one, the picture of the base item. */
  readonly imageAssetId?: string;
  readonly equipped: boolean;
  readonly effects: readonly HomebrewEffect[];
  /** Empty when it asks nothing in return. */
  readonly cost: string;
  readonly uses: HomebrewUses;
  readonly origin: HomebrewOrigin;
  readonly madeBy: string;
  readonly madeOn: string;
  readonly purpose: string;
  /** Made by a game master over the warning that the rules do not allow it. */
  readonly offRules: boolean;
}

export const baseSpellOf = (
  { baseItemId, baseKind }: Pick<HomebrewItem, 'baseItemId' | 'baseKind'>,
  { spells }: Pick<RuleProfile, 'spells'>,
): Spell | undefined =>
  baseKind === 'spell' ? spells.find(({ id }) => id === baseItemId) : undefined;

/** With its uses spent it is at most a plain item of its base. */
export const hasPower = ({ uses }: Pick<HomebrewItem, 'uses'>): boolean => {
  if (uses.kind === 'always') return true;
  return uses.kind === 'daily' ? !uses.spent : uses.left > 0;
};

export const isThere = ({ uses }: Pick<HomebrewItem, 'uses'>): boolean => {
  switch (uses.kind) {
    case 'charges':
      return uses.left > 0 || uses.whenSpent !== 'gone';
    default:
      return true;
  }
};

/** A spell is never worn. */
export const wornHomebrew = (items: readonly HomebrewItem[] = []): readonly HomebrewItem[] =>
  items.filter((item) => isThere(item) && item.equipped && item.baseKind === undefined);

/** Nothing from those whose uses are spent. */
export const homebrewEffects = (items?: readonly HomebrewItem[]): readonly HomebrewEffect[] =>
  wornHomebrew(items)
    .filter(hasPower)
    .flatMap(({ effects }) => effects);
