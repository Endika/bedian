import { mergeEvents } from '../gamelog/chatLines';
import { type GameEvent, NEWER_LIMIT } from '../gamelog/GameEvent';
import type { TableLink } from '../table/TableEvents';

/** Live events kept. */
export const FRESH_KEPT = 400;

export const keepNewest = (
  held: readonly GameEvent[],
  incoming: readonly GameEvent[],
): readonly GameEvent[] => mergeEvents(held, incoming).slice(-FRESH_KEPT);

export type Listing = { away: boolean; lost: boolean };

/**
 * Lived only while the person looks. Not after hiding or a lost connection until a later listing is
 * read, nor the first listing (never asked here) or a page so full that more follows.
 */
export type ListingWatch = {
  hide(): void;
  link(now: TableLink): void;
  begin(hidden: boolean): Listing;
  /** True when the `count` events are lived. */
  end(listing: Listing, hidden: boolean, count: number): boolean;
  /** What it was to settle stays pending. */
  fail(listing: Listing): void;
};

export function createListingWatch(): ListingWatch {
  let away = false;
  let lost = false;
  let connected = false;
  let rest = false;
  return {
    hide() {
      away = true;
    },
    link(now) {
      if (now === 'down') {
        if (connected) lost = true;
        return;
      }
      lost = false;
      connected = true;
    },
    begin(hidden) {
      const listing = { away, lost };
      if (!hidden) away = false;
      return listing;
    },
    end(listing, hidden, count) {
      const lived = !(listing.away || listing.lost || away || lost || hidden || rest);
      rest = count >= NEWER_LIMIT;
      return lived;
    },
    fail(listing) {
      away = away || listing.away;
    },
  };
}
