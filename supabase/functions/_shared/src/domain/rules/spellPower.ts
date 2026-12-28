// Generated from src/domain/rules/spellPower.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Spell, SpellDice, SpellEffect } from './RuleProfile.ts';

/** Levels at which a cantrip grows. */
const CANTRIP_LEVELS = [5, 11, 17];

export interface SpellPower {
  /** As a roll of the record: "8d6", "1d4+1". */
  readonly dice: string;
  readonly targets: number;
  /** Of the damage of another kind. */
  readonly also?: string;
  readonly later?: string;
}

const rolled = ({ count, die, plus, more = 0 }: SpellDice, steps: number): string =>
  `${count + more * steps}d${die}${plus === undefined ? '' : `+${plus}`}`;

export function spellPower(
  { level }: Pick<Spell, 'level'>,
  effect: Pick<SpellEffect, 'dice' | 'targets' | 'later'> & {
    readonly also?: { readonly dice: SpellDice };
    readonly fixed?: boolean;
  },
  { characterLevel, slotLevel }: { readonly characterLevel: number; readonly slotLevel: number },
): SpellPower {
  const steps =
    level === 0
      ? CANTRIP_LEVELS.filter((from) => from <= characterLevel).length
      : slotLevel - level;
  const { dice, targets = { count: 1 }, also, later, fixed } = effect;
  return {
    dice: fixed ? String(dice.count + (dice.more as number) * steps) : rolled(dice, steps),
    targets: targets.count + (targets.more ?? 0) * steps,
    ...(also && { also: rolled(also.dice, steps) }),
    ...(later && { later: rolled(later.dice, steps) }),
  };
}
