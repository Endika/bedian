// Generated from src/server/board/playerView.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type BoardToken,
  isShownToPlayers,
  looksForParty,
  shownToPlayers,
} from '../../domain/board/BoardToken.ts';
import { type FogMemory, isExplored } from '../../domain/board/fog/FogMemory.ts';
import type { Edge, GridMap, Light } from '../../domain/board/GridMap.ts';
import { isZoneVisibleToPlayers } from '../../domain/board/privacy.ts';
import { lightLevels } from '../../domain/board/visibility/lightLevels.ts';
import { buildOpacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';

export type BoardRole = 'gm' | 'player';

const asSeenByPlayers = (edge: Edge): Edge =>
  edge.kind === 'secretDoor' ? { kind: 'wall' } : edge;

/** Secret doors show as walls; zones, tokens, passages and lights are left out. */
export function projectMapForPlayers({ passages: _, ...map }: GridMap): GridMap {
  return {
    ...map,
    edges: {
      horizontal: map.edges.horizontal.map(asSeenByPlayers),
      vertical: map.edges.vertical.map(asSeenByPlayers),
    },
    zones: map.zones.filter(isZoneVisibleToPlayers),
    lights: [],
    tokens: [],
  };
}

/** Only fixed lights on explored cells, nothing of unseen rooms. */
export function lightsOfExplored(map: GridMap, explored: FogMemory, vision: VisionPolicy): Light[] {
  const opacity = buildOpacity(map, SIGHT_SCALE);
  return map.lights.filter(
    (light) =>
      light.tokenId === null &&
      lightLevels(map, opacity, [light], vision, 'dark').some(
        (level, index) => level !== 'dark' && isExplored(explored, index),
      ),
  );
}

/** The one place where a player's tokens are cut down. */
export function tokensFor(
  role: BoardRole,
  tokens: readonly BoardToken[],
  viewer: string | null,
): BoardToken[] {
  return role === 'gm'
    ? [...tokens]
    : byId(tokens.filter(isShownToPlayers).map((token) => shownToPlayers(token, viewer)));
}

const byId = (tokens: BoardToken[]): BoardToken[] =>
  tokens.sort((a, b) => a.id.localeCompare(b.id));

/** No copies, so a player's fog reveals no more than the server's. */
export const viewersOf = (tokens: readonly BoardToken[]): string[] =>
  byId(tokens.filter(looksForParty)).map(({ id }) => id);
