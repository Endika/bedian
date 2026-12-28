// Generated from src/domain/rules/spellPower.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Spell, SpellEffect } from './RuleProfile.ts';

/** Levels at which a cantrip grows. */
const CANTRIP_LEVELS = [5, 11, 17];

export interface SpellPower {
  /** As a roll of the record: "8d6", "1d4+1". */
  readonly dice: string;
  readonly targets: number;
}

export function spellPower(
  { level }: Pick<Spell, 'level'>,
  { dice, targets = { count: 1 } }: Pick<SpellEffect, 'dice' | 'targets'>,
  { characterLevel, slotLevel }: { readonly characterLevel: number; readonly slotLevel: number },
): SpellPower {
  const steps =
    level === 0
      ? CANTRIP_LEVELS.filter((from) => from <= characterLevel).length
      : slotLevel - level;
  const { count, die, plus, more = 0 } = dice;
  return {
    dice: `${count + more * steps}d${die}${plus === undefined ? '' : `+${plus}`}`,
    targets: targets.count + (targets.more ?? 0) * steps,
  };
}
