// Generated from src/domain/character/purse.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Currency } from '../rules/RuleProfile.ts';

export type Coins = Readonly<Record<string, number>>;

/**
 * The coins left after paying an amount of a currency, or null when they are not enough. It pays with the coins of
 * that currency, then with smaller ones, and last it breaks a larger one, whose change comes in the largest coins.
 */
export function paid(
  coins: Coins,
  currencies: readonly Currency[],
  { currencyId, amount }: { readonly currencyId: string; readonly amount: number },
): Coins | null {
  const byValue = [...currencies].sort((a, b) => a.valueInBase - b.valueInBase);
  const at = byValue.findIndex(({ id }) => id === currencyId);
  const own = byValue[at];
  if (own === undefined) return null;
  const left: Record<string, number> = { ...coins };
  let owed = amount * own.valueInBase;
  // Once the smaller ones are gone, going up from the bottom only finds the larger ones.
  for (const { id, valueInBase } of [own, ...byValue.slice(0, at).reverse(), ...byValue]) {
    const held = left[id] ?? 0;
    const used = Math.min(held, Math.ceil(owed / valueInBase));
    left[id] = held - used;
    owed -= used * valueInBase;
    // Stryker disable next-line EqualityOperator: equivalent, with nothing owed nothing more is used and there is no change
    if (owed <= 0) break;
  }
  if (owed > 0) return null;
  for (const { id, valueInBase } of byValue.reverse()) {
    const change = Math.floor(-owed / valueInBase);
    if (change === 0) continue;
    left[id] = (left[id] ?? 0) + change;
    owed += change * valueInBase;
  }
  return left;
}
