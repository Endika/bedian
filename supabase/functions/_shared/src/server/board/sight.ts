// Generated from src/server/board/sight.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellCode } from '../../domain/board/areaCells.ts';
import {
  type BoardToken,
  isWatched,
  looksForParty,
  toMapToken,
} from '../../domain/board/BoardToken.ts';
import { emptyFog, isExplored, mergeFog } from '../../domain/board/fog/FogMemory.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { computeVisibility } from '../../domain/board/visibility/computeVisibility.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { Sight } from './ports.ts';

const partyVisibility = (map: GridMap, tokens: readonly BoardToken[], vision: VisionPolicy) =>
  computeVisibility(
    { ...map, tokens: tokens.map(toMapToken) },
    tokens.filter(looksForParty).map((token) => ({
      tokenId: token.id,
      senses: { darkvisionFeet: token.darkvisionFeet },
    })),
    map.lights,
    vision,
  );

/** As `cellCode` numbers; every cell on a map with no fog. */
export function cellsSeenNow(
  map: GridMap,
  tokens: readonly BoardToken[],
  vision: VisionPolicy,
): Set<number> {
  const every = Array.from({ length: map.width * map.height }, (_, index) => index);
  const seen = map.fog
    ? mergeFog(emptyFog(map.width, map.height), partyVisibility(map, tokens, vision))
    : null;
  return new Set(
    every
      .filter((index) => seen === null || isExplored(seen, index))
      .map((index) => cellCode({ x: index % map.width, y: Math.floor(index / map.width) })),
  );
}

/** The party looks as one; copies look at nothing. */
export function observe(
  map: GridMap,
  tokens: readonly BoardToken[],
  vision: VisionPolicy,
): { tokens: BoardToken[]; sight: Sight } {
  const visibility = partyVisibility(map, tokens, vision);
  const seen = tokens.filter((token) => isWatched(token) && visibility.visibleTokens.has(token.id));
  return {
    tokens: tokens.map((token) =>
      isWatched(token)
        ? { ...token, visibleToParty: visibility.visibleTokens.has(token.id) }
        : token,
    ),
    sight: {
      explored: mergeFog(emptyFog(map.width, map.height), visibility),
      seen: seen.map((token) => token.id),
    },
  };
}
