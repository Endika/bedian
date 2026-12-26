import type { HomebrewItem } from '../character/Homebrew';
import { parseDiceSpec } from '../dice/parseDiceSpec';
import { isFixedDamage, isPlainDamage } from '../dice/plainDamage';
import { rollDice } from '../dice/rollDice';
import type { Rng } from '../shared/Rng';

const amountsOf = ({ effects }: Pick<HomebrewItem, 'effects'>): readonly string[] =>
  effects.flatMap((effect) =>
    effect.kind === 'healing' && isPlainDamage(effect.dice) ? [effect.dice] : [],
  );

export const heals = (item: Pick<HomebrewItem, 'effects'>): boolean => amountsOf(item).length > 0;

export const rollHealing = (item: Pick<HomebrewItem, 'effects'>, rng: Rng): number =>
  Math.max(
    0,
    amountsOf(item).reduce(
      (sum, amount) =>
        sum + (isFixedDamage(amount) ? Number(amount) : rollDice(parseDiceSpec(amount), rng).total),
      0,
    ),
  );
