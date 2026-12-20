import type { ZoneMark } from '../../server/board/ports';

/** A mark as the functions that write it take it; `cells` only for a creature that hides. */
export type MarkJson = {
  zone_id: string;
  score: number;
  dc: number;
  cells?: readonly number[];
};

export const toMarkJson = ({ zoneId, ...mark }: ZoneMark): MarkJson => ({
  zone_id: zoneId,
  ...mark,
});
