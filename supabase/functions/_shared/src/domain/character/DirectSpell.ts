// Generated from src/domain/character/DirectSpell.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AwardLine } from '../gamelog/award.ts';
import type { SpellEffect } from '../rules/RuleProfile.ts';
import type { SpellPower } from '../rules/spellPower.ts';

/** A spell as a character casts it now, ready to be rolled. */
export interface DirectSpell extends SpellPower {
  readonly id: string;
  readonly name: string;
  readonly economy: 'action' | 'bonus' | 'reaction';
  readonly effect: SpellEffect;
  readonly attackBonus: number;
  readonly saveDc: number;
  /** Of the spellcasting ability. */
  readonly modifier: number;
  /** Cast as a sorcerer, so an unleashed innate sorcery favours it. */
  readonly ofSorcerer?: boolean;
  /** Added to a single roll of its damage, when each target or ray has its own. */
  readonly once?: number;
  /** A ray that misses does half of its damage. */
  readonly halfOnMiss?: boolean;
  /** How many dice more those that show their highest may add. */
  readonly explodes?: number;
  /** How many times it may go on to another foe. */
  readonly leaps?: number;
  /** How many friends its area leaves out. */
  readonly spares?: number;
  /** The first it is aimed at resists it with disadvantage. */
  readonly heightened?: boolean;
  /** Paid for the metamagic called `name`; `was` counts those spent before. */
  readonly sorceryPoints?: { readonly name: string; readonly cost: number; readonly was: number };
  /** What its caster recovers when it heals another. */
  readonly healsCaster?: number;
  /** It was kept up already: it takes no slot and is not cast anew. */
  readonly repeats?: boolean;
  /** Not for a cantrip. */
  readonly line?: AwardLine;
  /** Kept up from now on, instead of the one before. */
  readonly concentrates?: { readonly spellId: string; readonly level: number };
  /** What it takes, when it takes something; `was` counts those spent before. */
  readonly slot?: { readonly key: string; readonly was: number };
}
