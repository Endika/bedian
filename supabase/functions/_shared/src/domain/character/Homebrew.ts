// Generated from src/domain/character/Homebrew.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, RuleProfile, Spell } from '../rules/RuleProfile.ts';

/** Whom an extra damage is for: a type of creature the rules know, or words that the game master reads. */
export type HomebrewFoe =
  | { readonly kind: 'type'; readonly creatureTypeId: string }
  | { readonly kind: 'words'; readonly text: string };

/** What gets the advantage: an ability check, a skill check or a saving throw. */
export type HomebrewRoll =
  | { readonly kind: 'ability'; readonly abilityId: AbilityId }
  | { readonly kind: 'skill'; readonly skillId: string }
  | { readonly kind: 'save'; readonly abilityId: AbilityId };

/** What a homebrew item does. The rules work out every kind but `words`, which the game master reads when it is used. */
export type HomebrewEffect =
  /** Added to the attack rolls and to the damage of the weapon. */
  | { readonly kind: 'attack'; readonly bonus: number }
  | { readonly kind: 'armor-class'; readonly bonus: number }
  | {
      readonly kind: 'damage';
      readonly dice: string;
      /** Null for the damage of the weapon itself. */
      readonly damageTypeId: string | null;
      /** Null for any creature. */
      readonly against: HomebrewFoe | null;
    }
  | { readonly kind: 'healing'; readonly dice: string }
  | { readonly kind: 'resistance'; readonly damageTypeId: string }
  | { readonly kind: 'advantage'; readonly on: HomebrewRoll }
  | { readonly kind: 'words'; readonly text: string };

/** What becomes of an item with no uses left: a plain one of its base, nothing, or itself again once it is recharged. */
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

/** Where an item was made: at a table, or before the character came to Bedian. */
export type HomebrewOrigin =
  | { readonly kind: 'campaign'; readonly campaignId: string; readonly campaignName: string }
  | { readonly kind: 'earlier' };

/**
 * An item, or a spell, that someone made up. It goes with the character for good, to any table, and it says who made it, where and
 * what for. It is made from an item or a spell of the rules, whose picture and use it has.
 */
export interface HomebrewItem {
  readonly id: string;
  readonly name: string;
  readonly baseItemId: string;
  /** Whether `baseItemId` is a spell; missing for an item. An item and a spell may share their id, as Shield does. */
  readonly baseKind?: 'spell';
  /** The file of a picture of its own; without one it has that of the item it is made from. */
  readonly imageAssetId?: string;
  readonly equipped: boolean;
  readonly effects: readonly HomebrewEffect[];
  /** What it asks in return, in words; empty when nothing. */
  readonly cost: string;
  readonly uses: HomebrewUses;
  readonly origin: HomebrewOrigin;
  readonly madeBy: string;
  readonly madeOn: string;
  readonly purpose: string;
  /** Made by a game master over the warning that the rules do not allow it. */
  readonly offRules: boolean;
}

/** The spell of the rules it is made from; undefined for an item. */
export const baseSpellOf = (
  { baseItemId, baseKind }: Pick<HomebrewItem, 'baseItemId' | 'baseKind'>,
  { spells }: Pick<RuleProfile, 'spells'>,
): Spell | undefined =>
  baseKind === 'spell' ? spells.find(({ id }) => id === baseItemId) : undefined;

/** Whether it still does what makes it special: with its uses spent it is at most a plain item of its base. */
export const hasPower = ({ uses }: Pick<HomebrewItem, 'uses'>): boolean => {
  if (uses.kind === 'always') return true;
  return uses.kind === 'daily' ? !uses.spent : uses.left > 0;
};

/** Whether there is an item at all, which there is not once it is used up and was to vanish. */
export const isThere = ({ uses }: Pick<HomebrewItem, 'uses'>): boolean => {
  switch (uses.kind) {
    case 'charges':
      return uses.left > 0 || uses.whenSpent !== 'gone';
    default:
      return true;
  }
};

/** The homebrew items a character wears or wields, which a spell never is. */
export const wornHomebrew = (items: readonly HomebrewItem[] = []): readonly HomebrewItem[] =>
  items.filter((item) => isThere(item) && item.equipped && item.baseKind === undefined);

/** What the homebrew items worn do now: nothing from the ones whose uses are spent. */
export const homebrewEffects = (items?: readonly HomebrewItem[]): readonly HomebrewEffect[] =>
  wornHomebrew(items)
    .filter(hasPower)
    .flatMap(({ effects }) => effects);
