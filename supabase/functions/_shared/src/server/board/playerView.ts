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

/**
 * The map as players may hold it, from the whole one. An undiscovered secret door is a plain wall (a
 * discovered one is stored as a door), and the zones, the tokens, the ways to other boards and every light are left out: tokens
 * are served by their own table, and lights by `lightsOfExplored`, as they depend on what the party
 * has explored, which a stored copy of the map cannot follow.
 */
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

/**
 * The fixed lights that shine on a cell the party has explored: the ones its sight can already
 * depend on, and nothing of the rooms it has not seen. The ambient light of the map is not the
 * light's own, and a light that a token carries is not fixed.
 */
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

/**
 * The tokens a person may be told about. The game master gets all of them; a player only those
 * players are shown, as players read them, with all the bars of the tokens `viewer` carries. `observe` has decided `visibleToParty` by sight before this
 * runs, so this is the one place where the answer to a player is cut down, and where what only the
 * game master knows of a token is taken away.
 */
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

/**
 * The ids of the tokens whose sight counts for the party, for the fog a player's screen draws: a copy
 * is left out whoever asks, so the screen reveals no more of the map than the server does. In order of id,
 * which says nothing of when they were placed.
 */
export const viewersOf = (tokens: readonly BoardToken[]): string[] =>
  byId(tokens.filter(looksForParty)).map(({ id }) => id);
