import type { GridMap, Light, Zone, ZoneKind } from './GridMap';

/**
 * What a player may be shown, as a whitelist: the projection for players (C11) starts from
 * these and nothing else. Zones are the game master's by default, every kind of them (a trigger
 * tells as much as a trap), so no kind is listed. A new kind of zone stays secret until someone
 * adds it here on purpose.
 */
export const PLAYER_VISIBLE_ZONE_KINDS: readonly ZoneKind[] = [];

export const isZoneVisibleToPlayers = (zone: Pick<Zone, 'kind'>): boolean =>
  PLAYER_VISIBLE_ZONE_KINDS.includes(zone.kind);

/** A light is as hidden as the token that carries it; a fixed light is not hidden by itself. */
export function isLightHidden(map: GridMap, light: Light): boolean {
  const carrier =
    light.tokenId === null ? undefined : map.tokens.find((t) => t.id === light.tokenId);
  return carrier?.hidden === true;
}
