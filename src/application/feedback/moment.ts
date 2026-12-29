import { isTablePath } from '../navigation/paths';
import type { Seen } from './recorder';

/** The database refuses one larger than 400 kB. */
const MAX_BYTES = 380_000;

export type Place = {
  path: string;
  version: string;
  browser: string;
  screen: { width: number; height: number };
  at: string;
};

export type Moment = Place & Partial<Seen>;

const bytesOf = (moment: Moment): number => new TextEncoder().encode(JSON.stringify(moment)).length;

/** Away from a table nothing of the last one is sent; what does not fit goes, the board last. */
export function momentOf(place: Place, { calls, errors, ...table }: Seen): Moment {
  const small = { ...place, calls, errors };
  if (!isTablePath(place.path)) return small;
  const { campaignId, board } = table;
  return (
    [
      { ...small, ...table },
      { ...small, campaignId, board },
    ].find((moment) => bytesOf(moment) <= MAX_BYTES) ?? { ...small, campaignId }
  );
}
