import type { CombatEntry, Resources } from './CombatGateway';

/**
 * What one creature of the slot has left. The server may tell each creature apart; when it does not, what it
 * tells of the slot is every creature's. A creature it does not list has nothing told.
 */
export function resourcesOf(entry: CombatEntry, tokenId: string): Resources | null {
  if (entry.resources === null) return null;
  if (entry.creatures === null) return entry.resources;
  return entry.creatures.find((creature) => creature.tokenId === tokenId)?.resources ?? null;
}
