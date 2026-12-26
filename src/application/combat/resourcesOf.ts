import type { CombatEntry, Resources } from './CombatGateway';

/** Without per creature data the slot's applies to each; an unlisted creature has none. */
export function resourcesOf(entry: CombatEntry, tokenId: string): Resources | null {
  if (entry.resources === null) return null;
  if (entry.creatures === null) return entry.resources;
  return entry.creatures.find((creature) => creature.tokenId === tokenId)?.resources ?? null;
}
