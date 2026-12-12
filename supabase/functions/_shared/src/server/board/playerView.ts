// Generated from src/server/board/playerView.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import type { Edge, GridMap } from '../../domain/board/GridMap.ts';
import { isZoneVisibleToPlayers } from '../../domain/board/privacy.ts';

export type BoardRole = 'gm' | 'player';

const asSeenByPlayers = (edge: Edge): Edge =>
  edge.kind === 'secretDoor' ? { kind: 'wall' } : edge;

/**
 * The map as players may hold it, from the whole one. An undiscovered secret door is a plain wall (a
 * discovered one is stored as a door), and the zones, the tokens and the lights that a token carries
 * are left out: tokens are served by their own table, lights with them.
 */
export function projectMapForPlayers(map: GridMap): GridMap {
  return {
    ...map,
    edges: {
      horizontal: map.edges.horizontal.map(asSeenByPlayers),
      vertical: map.edges.vertical.map(asSeenByPlayers),
    },
    zones: map.zones.filter(isZoneVisibleToPlayers),
    lights: map.lights.filter((light) => light.tokenId === null),
    tokens: [],
  };
}

/**
 * The tokens a person may be told about. The game master gets all of them; a player only those
 * players are shown. Sight, fog and who sees what (C13) will decide `visibleToParty` before this runs,
 * so this is the one place where the answer to a player is cut down.
 */
export function tokensFor(role: BoardRole, tokens: readonly BoardToken[]): BoardToken[] {
  return role === 'gm' ? [...tokens] : tokens.filter(isShownToPlayers);
}
