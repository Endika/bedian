// Generated from src/domain/board/privacy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GridMap, Light, Zone, ZoneKind } from './GridMap.ts';

/**
 * The only zone kinds players are told of. Empty, as a trigger tells as much as a trap: a new kind
 * stays secret until added here on purpose.
 */
export const PLAYER_VISIBLE_ZONE_KINDS: readonly ZoneKind[] = [];

export const isZoneVisibleToPlayers = (zone: Pick<Zone, 'kind'>): boolean =>
  PLAYER_VISIBLE_ZONE_KINDS.includes(zone.kind);

export function isLightHidden(map: GridMap, light: Light): boolean {
  const carrier = map.tokens.find((t) => t.id === light.tokenId);
  return carrier?.hidden === true;
}
