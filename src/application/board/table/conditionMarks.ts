import type { BoardToken } from '../../../domain/board/BoardToken';
import { type Badge, badgesOfToken } from './conditionLabels';

/** The badges of a token that carries conditions or exhaustion, with where it stands. */
export type ConditionMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  badges: Badge[];
  /** The mark in words, for those who cannot see it. */
  text: string;
};

/** The marks of the tokens that are dead or carry a condition or a level of exhaustion; the server sends only those the person may read. */
export function conditionMarks(tokens: readonly BoardToken[]): ConditionMark[] {
  return tokens.flatMap((token) => {
    const badges = badgesOfToken(token);
    const { id, x, y, size } = token;
    return badges.length === 0
      ? []
      : [
          {
            id,
            x,
            y,
            size,
            badges,
            text: `${token.label}: ${badges.map(({ name }) => name).join(', ')}`,
          },
        ];
  });
}

/** The conditions of the tokens in words, for the summary of the board; empty when there are none to tell. */
export const conditionsSummary = (marks: readonly ConditionMark[]): string =>
  marks.length === 0 ? '' : `Condiciones: ${marks.map(({ text }) => text).join('; ')}.`;

/** The most a badge grows to, in pixels, and the least it shrinks to before it cannot be read. */
const BADGE_MOST_PX = 16;
const BADGE_LEAST_PX = 10;
const BADGE_GAP_PX = 2;

/** How the badges of a token lie along the top of its cell: how big each is, how many are drawn and how many are left to a «+N». */
export type BadgeLayout = { badge: number; inset: number; shown: number; hidden: number };

/**
 * The layout of `count` badges inside a token of `size` cells of `cellPx` pixels: one row from the top left, inside
 * the cell and leaving room at the right for the mark of the side. When they do not all fit, the last place holds
 * the number of the ones that are left out.
 */
export function badgeLayout(cellPx: number, size: number, count: number): BadgeLayout {
  const badge = Math.max(BADGE_LEAST_PX, Math.min(cellPx * 0.3, BADGE_MOST_PX));
  const inset = Math.max(2, cellPx * 0.06);
  const room = Math.floor(
    (size * cellPx - 2 * inset - badge + BADGE_GAP_PX) / (badge + BADGE_GAP_PX),
  );
  const places = Math.max(1, room);
  const shown = count <= places ? count : places - 1;
  return { badge, inset, shown, hidden: count - shown };
}
