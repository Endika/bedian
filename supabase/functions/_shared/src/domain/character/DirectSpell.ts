// Generated from src/domain/character/DirectSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AwardLine } from '../gamelog/award.ts';
import type { SpellEffect } from '../rules/RuleProfile.ts';
import type { SpellPower } from '../rules/spellPower.ts';

/** A spell as a character casts it now, ready to be rolled. */
export interface DirectSpell extends SpellPower {
  readonly id: string;
  readonly name: string;
  readonly economy: 'action' | 'bonus';
  readonly effect: SpellEffect;
  readonly attackBonus: number;
  readonly saveDc: number;
  /** Of the spellcasting ability. */
  readonly modifier: number;
  /** Not for a cantrip. */
  readonly line?: AwardLine;
  /** What it takes, when it takes something; `was` counts those spent before. */
  readonly slot?: { readonly key: string; readonly was: number };
}
