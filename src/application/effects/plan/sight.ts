import type { Cell } from '../../../domain/board/edges';
import { gridLine } from '../../../domain/board/gridLine';
import { isClearCell } from '../../board/table/fogShade';
import type { Who } from '../../gamelog/combatEvents';
import type { Frame, Placed, Point } from './Plan';

export const centre = ({ x, y, size }: Placed): Point => ({ x: x + size / 2, y: y + size / 2 });

export const cellOf = ({ x, y, size }: Placed): Cell => {
  const reach = Math.floor((size - 1) / 2);
  return { x: x + reach, y: y + reach };
};

export const found = (frame: Frame, who: Who): Placed | null =>
  who === null ? null : (frame.tokens.find((token) => token.id === who.tokenId) ?? null);

/**
 * Beyond the map nothing is seen; `isClearCell` already covers above and below, so only the sides
 * are checked.
 */
export function covered(frame: Frame, cell: Cell): boolean {
  const { fog } = frame;
  if (frame.whole || fog === null) return false;
  return cell.x < 0 || cell.x >= fog.width || !isClearCell(fog, cell);
}

export const degrees = (from: Point, to: Point): number =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

export const distance = (from: Point, to: Point): number =>
  Math.hypot(to.x - from.x, to.y - from.y);

/** The ends are not checked: both are seen. */
export const clearBetween = (frame: Frame, a: Placed, b: Placed): boolean =>
  gridLine(cellOf(a), cellOf(b))
    .slice(1, -1)
    .every((cell) => !covered(frame, cell));
