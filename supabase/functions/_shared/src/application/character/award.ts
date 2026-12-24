// Generated from src/application/character/award.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import { paid } from '../../domain/character/purse.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import type { Currency, RuleProfile } from '../../domain/rules/RuleProfile.ts';
import {
  MAX_COINS,
  MAX_KEEPSAKES,
  MAX_STACK,
  withCoins,
  withItem,
  withKeepsake,
  withoutItem,
  withoutKeepsake,
  withQuantity,
} from './sheet/edits.ts';
import { catalogueOf } from './wizard/catalogue.ts';

/** What the story gives a character, or takes from it when the amount is below zero; never zero. */
export type Award = { readonly amount: number } & (
  | { readonly of: 'coins'; readonly currencyId: string }
  | { readonly of: 'item'; readonly itemId: string }
  /** Something of the story that is in no book of rules. */
  | { readonly of: 'keepsake'; readonly name: string }
);

export type AwardRefusal = 'unknown_id' | 'not_enough_coins' | 'not_carried' | 'bag_full';

export type Awarded =
  | { readonly ok: true; readonly character: Character; readonly line: AwardLine }
  | { readonly ok: false; readonly code: AwardRefusal };

const refused = (code: AwardRefusal): Awarded => ({ ok: false, code });

const alike = (a: string, b: string): boolean =>
  a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

function awardCoins(
  character: Character,
  { currencies }: RuleProfile,
  currency: Currency,
  amount: number,
): Awarded {
  const { id, abbreviation: what } = currency;
  const line: AwardLine = { of: 'coins', what, amount };
  // Stryker disable next-line EqualityOperator: equivalent, an award is never of zero
  if (amount > 0) {
    const held = character.coins[id] ?? 0;
    return held + amount > MAX_COINS
      ? refused('bag_full')
      : { ok: true, character: withCoins(character, id, held + amount), line };
  }
  const coins = paid(character.coins, currencies, { currencyId: id, amount: -amount });
  return coins === null
    ? refused('not_enough_coins')
    : { ok: true, character: { ...character, coins }, line };
}

function awardItem(character: Character, itemId: string, what: string, amount: number): Awarded {
  const line: AwardLine = { of: 'item', what, amount };
  const held = character.equipment.find((entry) => entry.itemId === itemId)?.quantity ?? 0;
  const left = held + amount;
  if (left < 0) return refused('not_carried');
  if (left > MAX_STACK) return refused('bag_full');
  // Stryker disable next-line EqualityOperator: equivalent, an award is never of zero
  if (amount > 0) return { ok: true, character: withItem(character, itemId, amount), line };
  return {
    ok: true,
    character: left === 0 ? withoutItem(character, itemId) : withQuantity(character, itemId, left),
    line,
  };
}

function awardKeepsake(character: Character, asked: string, amount: number): Awarded {
  const { keepsakes = [] } = character;
  const known = keepsakes.find(({ name }) => alike(name, asked));
  const name = known?.name ?? asked;
  const line: AwardLine = { of: 'item', what: name, amount };
  const left = (known?.quantity ?? 0) + amount;
  if (left < 0) return refused('not_carried');
  if (left > MAX_STACK || (known === undefined && keepsakes.length >= MAX_KEEPSAKES)) {
    return refused('bag_full');
  }
  // Stryker disable next-line EqualityOperator: equivalent, an award is never of zero
  if (amount > 0) return { ok: true, character: withKeepsake(character, name, amount), line };
  const without = withoutKeepsake(character, name);
  return {
    ok: true,
    character: left === 0 ? without : withKeepsake(without, name, left),
    line,
  };
}

/** The character with what the story gives it, or without what it takes, and the line that tells it; or why it cannot be. */
export function awarded(character: Character, profile: RuleProfile, award: Award): Awarded {
  const { amount } = award;
  switch (award.of) {
    case 'coins': {
      const currency = profile.currencies.find(({ id }) => id === award.currencyId);
      return currency === undefined
        ? refused('unknown_id')
        : awardCoins(character, profile, currency, amount);
    }
    case 'item': {
      const item = catalogueOf(profile).find(({ id }) => id === award.itemId);
      return item === undefined
        ? refused('unknown_id')
        : awardItem(character, item.id, item.name, amount);
    }
    case 'keepsake':
      return awardKeepsake(character, award.name, amount);
  }
}
