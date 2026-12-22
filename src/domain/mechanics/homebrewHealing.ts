import type { HomebrewItem } from '../character/Homebrew';
import { parseDiceSpec } from '../dice/parseDiceSpec';
import { isFixedDamage, isPlainDamage } from '../dice/plainDamage';
import { rollDice } from '../dice/rollDice';
import type { Rng } from '../shared/Rng';

/** The amounts an item heals, leaving out what is no roll. */
const amountsOf = ({ effects }: Pick<HomebrewItem, 'effects'>): readonly string[] =>
  effects.flatMap((effect) =>
    effect.kind === 'healing' && isPlainDamage(effect.dice) ? [effect.dice] : [],
  );

export const heals = (item: Pick<HomebrewItem, 'effects'>): boolean => amountsOf(item).length > 0;

/** The hit points one use of an item gives back, never fewer than none. */
export const rollHealing = (item: Pick<HomebrewItem, 'effects'>, rng: Rng): number =>
  Math.max(
    0,
    amountsOf(item).reduce(
      (sum, amount) =>
        sum + (isFixedDamage(amount) ? Number(amount) : rollDice(parseDiceSpec(amount), rng).total),
      0,
    ),
  );
