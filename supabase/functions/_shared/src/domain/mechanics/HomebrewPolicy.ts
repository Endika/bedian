// Generated from src/domain/mechanics/HomebrewPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HomebrewItem } from '../character/Homebrew.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';

export type WeighedHomebrew = Pick<HomebrewItem, 'baseItemId' | 'baseKind' | 'effects' | 'uses'>;

/** `likeId` is the magic item of the rules it is most like. */
export type HomebrewWeight = { readonly points: number; readonly likeId: string | null };

export type HomebrewMeasure = {
  /** In the order of the effects; null for words, which only a person can weigh. */
  readonly weights: readonly (HomebrewWeight | null)[];
  readonly total: number;
  /** A total over it breaks the game. */
  readonly allowance: number;
};

/** Must be pure and never throw on an item a sheet can hold. */
export interface HomebrewPolicy {
  measure(
    item: WeighedHomebrew,
    level: number,
    profile: Pick<RuleProfile, 'spells'>,
  ): HomebrewMeasure;
}
