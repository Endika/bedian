import type { BoardToken } from '../../../domain/board/BoardToken';
import { type Badge, badgesOfToken } from './conditionLabels';

export type ConditionMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  badges: Badge[];
  text: string;
};

/** The server sends only those the person may read. */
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

export const conditionsSummary = (marks: readonly ConditionMark[]): string =>
  marks.length === 0 ? '' : `Condiciones: ${marks.map(({ text }) => text).join('; ')}.`;

const BADGE_MOST_PX = 16;
const BADGE_LEAST_PX = 10;
const BADGE_GAP_PX = 2;

/** `hidden` are left to a «+N». */
export type BadgeLayout = { badge: number; inset: number; shown: number; hidden: number };

/**
 * One row from the top left, leaving room on the right for the side mark; the last place holds the
 * count left out.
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
