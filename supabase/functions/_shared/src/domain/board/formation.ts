// Generated from src/domain/board/formation.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from './BoardToken.ts';
import type { Cell } from './edges.ts';
import { FOOTPRINT_OF, type GridMap, type SizeCategory, type TokenSide } from './GridMap.ts';
import { givenPortraitOf } from './peoplePortraits.ts';

/** One token of a formation: what is kept of it, and where it stands from the corner of the group. */
export type FormationToken = {
  label: string;
  side: TokenSide;
  category: SizeCategory;
  ambientScript: string | null;
  /** The bestiary creature the token was made from. */
  monsterId: string | null;
  /** The portrait of a person it was given, or null for the face of what it is made from. */
  defaultPortrait: string | null;
  speedFeet: number;
  hidden: boolean;
  /** How hard it is to notice while it hides, or null for one that nobody notices. */
  noticeDc: number | null;
  ownerId: string | null;
  /** The character the token was made from: it is made from it again, and the sheet gives it its size, speed and senses. */
  characterId: string | null;
  dx: number;
  dy: number;
};

/** Tokens as they stand with respect to each other, with no board: what a copy keeps. */
export type Formation = readonly FormationToken[];

/**
 * The formation of some tokens: the name, the side, the size, the ambient script, the creature, the portrait it was given, the speed, whether they are hidden and how hard
 * they are to notice, who moves each and the character each was made from, and the cells between them, counted from the left of the leftmost and the top of the topmost.
 * The id, the light and what the party sees of them are not kept: the board they go to makes its own.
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

/** The tokens laid out in rows, as square as can be, each cell as wide as the biggest of them. */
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

/** The formation as it stands while it spans no more than twice what it does in rows, and in rows when it is more scattered. */
export function closedUp(formation: Formation): Formation {
  const rows = inRows(formation);
  const [now, close] = [extentOf(formation), extentOf(rows)];
  const most = 2 * Math.max(close.width, close.height);
  return Math.max(now.width, now.height) <= most ? formation : rows;
}

/** The cells a formation spans from its corner. */
export function extentOf(formation: Formation): { width: number; height: number } {
  return {
    width: Math.max(...formation.map((token) => token.dx + FOOTPRINT_OF[token.category])),
    height: Math.max(...formation.map((token) => token.dy + FOOTPRINT_OF[token.category])),
  };
}

/** The cell nearest to `cell` for the corner of a formation to lie wholly on the map, where the map is big enough. */
export function clampCorner(cell: Cell, formation: Formation, map: GridMap): Cell {
  const { width, height } = extentOf(formation);
  return {
    x: Math.max(0, Math.min(cell.x, map.width - width)),
    y: Math.max(0, Math.min(cell.y, map.height - height)),
  };
}
