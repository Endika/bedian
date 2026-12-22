// Generated from src/domain/mechanics/HomebrewPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewItem } from '../character/Homebrew.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';

/** What is weighed of an item. */
export type WeighedHomebrew = Pick<HomebrewItem, 'baseItemId' | 'baseKind' | 'effects' | 'uses'>;

/** What one effect of an item is worth, and the magic item of the rules it is most like, when there is one. */
export type HomebrewWeight = { readonly points: number; readonly likeId: string | null };

/** How an item stands against the rules for a character of a level. */
export type HomebrewMeasure = {
  /** One for each effect, in their order; null for words, which only a person can weigh. */
  readonly weights: readonly (HomebrewWeight | null)[];
  /** What the effects that can be weighed add up to, once the uses count. */
  readonly total: number;
  /** The most the rules give a character of the level: a total over it breaks the game. */
  readonly allowance: number;
};

/** How a profile weighs the items people make up. It must be pure, and never throw on an item a sheet can hold. */
export interface HomebrewPolicy {
  measure(
    item: WeighedHomebrew,
    level: number,
    profile: Pick<RuleProfile, 'spells'>,
  ): HomebrewMeasure;
}
