// Generated from src/domain/character/spellSlots.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, SpentSlots } from './Character.ts';
import type { DerivedStats } from './DerivedStats.ts';

/** The key of the slots of Pact Magic, which a short rest gives back; those of the rest have their level for a key. */
export const PACT_SLOTS = 'pact';

/** The slots of one level a character has, and how many it has not spent. */
export interface SlotPool {
  readonly key: string;
  readonly level: number;
  readonly total: number;
  readonly left: number;
}

/** The slots of a character by level, those of Pact Magic last. */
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

/** The key of what is spent of a spell that is cast without a slot some times between long rests; it is kept with the slots. */
export const freeKey = (spellId: string): string => `free-${spellId}`;

/** The key of the sorcery points spent, kept with the slots. */
export const SORCERY_POINTS = 'sorcery-points';

/** The slot a spell takes: the lowest left that serves, one of Pact Magic before another of its level, as it comes back sooner. */
export function slotFor(pools: readonly SlotPool[], level: number): SlotPool | undefined {
  const able = pools.filter((pool) => pool.left > 0 && pool.level >= level);
  const lowest = Math.min(...able.map((pool) => pool.level));
  const serving = able.filter((pool) => pool.level === lowest);
  return serving.find(({ key }) => key === PACT_SLOTS) ?? serving[0];
}

/** The character with that many slots of a kind spent, and nothing said of slots when none is. */
export function withSpentSlots(character: Character, key: string, count: number): Character {
  const { spentSlots, ...rest } = character;
  const spent = Object.fromEntries(
    Object.entries({ ...spentSlots, [key]: count }).filter(([, many]) => many > 0),
  );
  return Object.keys(spent).length === 0 ? rest : { ...rest, spentSlots: spent };
}
