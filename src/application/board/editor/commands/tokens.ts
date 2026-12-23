import { fitsAt } from '../../../../domain/board/footprint';
import {
  FOOTPRINT_OF,
  type GridMap,
  type MapToken,
  type SizeCategory,
  type TokenKind,
  type TokenSide,
} from '../../../../domain/board/GridMap';
import { PLACEABLE_SIDES, type PlaceableSide } from '../entities';
import { accepted, unchanged } from './accepted';

export type PlacementProblem = 'outside' | 'overlap';

/** Why a square of `size` cells with its top left cell at (`x`, `y`) cannot be there, ignoring the token `except`; null when it can. For the screens: the commands themselves answer with the same map. */
export function placementProblem(
  map: GridMap,
  { x, y }: { x: number; y: number },
  size: number,
  except: string | null = null,
): PlacementProblem | null {
  if (!fitsAt(map, size, { x, y })) return 'outside';
  const crowded = map.tokens.some(
    (token) =>
      token.id !== except &&
      x < token.x + token.size &&
      token.x < x + size &&
      y < token.y + token.size &&
      token.y < y + size,
  );
  return crowded ? 'overlap' : null;
}

export type TokenDraft = {
  id: string;
  x: number;
  y: number;
  category: SizeCategory;
  label: string;
  kind: Exclude<TokenKind, 'player'>;
  side: PlaceableSide;
  hidden: boolean;
  monsterId: string | null;
};

/** A token at its top left cell; the same map when it would be outside, on another token, of the party, or not valid. */
export function placeToken(map: GridMap, draft: TokenDraft): GridMap {
  if (!PLACEABLE_SIDES.includes(draft.side)) return map;
  const token: MapToken = { ...draft, size: FOOTPRINT_OF[draft.category], ownerId: null };
  return accepted({ ...map, tokens: [...map.tokens, token] }, map);
}

/** Moves a token, and the light it carries with it. */
export function moveToken(map: GridMap, id: string, to: { x: number; y: number }): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current || (current.x === to.x && current.y === to.y)) return map;
  return accepted(carry(map, current, { ...current, ...to }), map);
}

/** The map with `current` replaced by `changed`, and the lights it carries standing on its cell. */
const carry = (map: GridMap, current: MapToken, changed: MapToken): GridMap => ({
  ...map,
  tokens: map.tokens.map((token) => (token === current ? changed : token)),
  lights: map.lights.map((light) =>
    light.tokenId === current.id ? { ...light, x: changed.x, y: changed.y } : light,
  ),
});

export type TokenPatch = {
  label?: string;
  side?: TokenSide;
  hidden?: boolean;
  category?: SizeCategory;
};

/** Renames a token, changes its side (never to the party), hides or shows it, or resizes it from its top left cell; the same map when nothing differs or the result would not fit. */
export function updateToken(map: GridMap, id: string, patch: TokenPatch): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current || unchanged(current, patch) || patch.side === 'party') return map;
  const size = patch.category === undefined ? current.size : FOOTPRINT_OF[patch.category];
  return accepted(carry(map, current, { ...current, ...patch, size }), map);
}

/** Takes the token off the map; a light it carried stays at the token's cell as a fixed light. */
export function deleteToken(map: GridMap, id: string): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current) return map;
  return accepted(
    {
      ...map,
      tokens: map.tokens.filter((token) => token !== current),
      lights: map.lights.map((light) =>
        light.tokenId === id ? { ...light, x: current.x, y: current.y, tokenId: null } : light,
      ),
    },
    map,
  );
}
