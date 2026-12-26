// Generated from src/domain/board/formation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from './BoardToken.ts';
import type { Cell } from './edges.ts';
import { FOOTPRINT_OF, type GridMap, type SizeCategory, type TokenSide } from './GridMap.ts';
import { givenPortraitOf } from './peoplePortraits.ts';

export type FormationToken = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  ambientScript: string | null;
  monsterId: string | null;
  /** Null: the face of what it is made from. */
  defaultPortrait: string | null;
  speedFeet: number;
  hidden: boolean;
  /** Null: nobody notices it. */
  noticeDc: number | null;
  ownerId: string | null;
  /** A copy is made from the character again: the sheet gives it size, speed and senses. */
  characterId: string | null;
  dx: number;
  dy: number;
};

export type Formation = readonly FormationToken[];

/**
 * `dx` and `dy` count from the left of the leftmost and the top of the topmost. Id, light and what
 * the party sees are not kept.
 */
export function formationOf(tokens: readonly BoardToken[]): Formation {
  const left = Math.min(...tokens.map((token) => token.x));
  const top = Math.min(...tokens.map((token) => token.y));
  return tokens.map((token) => ({
    label: token.label,
    side: token.side,
    category: token.category,
    ambientScript: token.ambientScript,
    monsterId: token.monsterId,
    defaultPortrait: givenPortraitOf(token.defaultPortrait),
    speedFeet: token.speedFeet,
    hidden: token.hidden,
    noticeDc: token.noticeDc,
    ownerId: token.ownerId,
    characterId: token.characterId,
    dx: token.x - left,
    dy: token.y - top,
  }));
}

export function inRows<T extends Pick<FormationToken, 'category'>>(
  tokens: readonly T[],
): (T & { dx: number; dy: number })[] {
  const stride = Math.max(...tokens.map(({ category }) => FOOTPRINT_OF[category]));
  const columns = Math.ceil(Math.sqrt(tokens.length));
  return tokens.map((token, index) => ({
    ...token,
    dx: (index % columns) * stride,
    dy: Math.floor(index / columns) * stride,
  }));
}

/**
 * Kept while it spans no more than twice what it would in rows; laid in rows when more scattered.
 */
export function closedUp(formation: Formation): Formation {
  const rows = inRows(formation);
  const [now, close] = [extentOf(formation), extentOf(rows)];
  const most = 2 * Math.max(close.width, close.height);
  return Math.max(now.width, now.height) <= most ? formation : rows;
}

export function extentOf(formation: Formation): { width: number; height: number } {
  return {
    width: Math.max(...formation.map((token) => token.dx + FOOTPRINT_OF[token.category])),
    height: Math.max(...formation.map((token) => token.dy + FOOTPRINT_OF[token.category])),
  };
}

export function clampCorner(cell: Cell, formation: Formation, map: GridMap): Cell {
  const { width, height } = extentOf(formation);
  return {
    x: Math.max(0, Math.min(cell.x, map.width - width)),
    y: Math.max(0, Math.min(cell.y, map.height - height)),
  };
}
