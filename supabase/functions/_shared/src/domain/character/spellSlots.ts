// Generated from src/domain/character/spellSlots.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, SpentSlots } from './Character.ts';
import type { DerivedStats } from './DerivedStats.ts';

/** Pact Magic slots, back after a short rest; the other slots are keyed by level. */
export const PACT_SLOTS = 'pact';

export interface SlotPool {
  readonly key: string;
  readonly level: number;
  readonly total: number;
  readonly left: number;
}

/** By level, Pact Magic last. */
export function slotsOf(
  { spellSlots, pactMagic }: Pick<DerivedStats, 'spellSlots' | 'pactMagic'>,
  spent: SpentSlots = {},
): SlotPool[] {
  const pool = (key: string, level: number, total: number): SlotPool => ({
    key,
    level,
    total,
    left: Math.max(0, total - (spent[key] ?? 0)),
  });
  return [
    ...spellSlots.map((total, index) => pool(`${index + 1}`, index + 1, total)),
    pool(PACT_SLOTS, pactMagic?.slotLevel ?? 0, pactMagic?.slots ?? 0),
  ].filter(({ total }) => total > 0);
}

/** For a spell cast without a slot some times between long rests; kept with the slots. */
export const freeKey = (spellId: string): string => `free-${spellId}`;

export const SORCERY_POINTS = 'sorcery-points';

/** The lowest level that serves; Pact Magic first, as it comes back sooner. */
export function slotFor(pools: readonly SlotPool[], level: number): SlotPool | undefined {
  const able = pools.filter((pool) => pool.left > 0 && pool.level >= level);
  const lowest = Math.min(...able.map((pool) => pool.level));
  const serving = able.filter((pool) => pool.level === lowest);
  return serving.find(({ key }) => key === PACT_SLOTS) ?? serving[0];
}

/** `spentSlots` is left out when nothing is spent. */
export function withSpentSlots(character: Character, key: string, count: number): Character {
  const { spentSlots, ...rest } = character;
  const spent = Object.fromEntries(
    Object.entries({ ...spentSlots, [key]: count }).filter(([, many]) => many > 0),
  );
  return Object.keys(spent).length === 0 ? rest : { ...rest, spentSlots: spent };
}
