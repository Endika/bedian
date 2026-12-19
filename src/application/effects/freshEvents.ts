import { mergeEvents } from '../gamelog/chatLines';
import { type GameEvent, NEWER_LIMIT } from '../gamelog/GameEvent';
import type { TableLink } from '../table/TableEvents';

/** How many of the events that arrived live are kept: the screen takes them as they come. */
export const FRESH_KEPT = 400;

export const keepNewest = (
  held: readonly GameEvent[],
  incoming: readonly GameEvent[],
): readonly GameEvent[] => mergeEvents(held, incoming).slice(-FRESH_KEPT);

/** What the screen knew when it asked for the new events. */
export type Listing = { away: boolean; lost: boolean };

/**
 * Tells which of the events a screen reads were lived and which are the past. What arrives while the
 * person is looking is lived. Nothing is, after the page was hidden or the live connection was lost
 * until a listing asked afterwards has been read, and the same goes for the first listing, which the
 * screen never asks this about, and for a page so full that the next one is the rest of it.
 */
export type ListingWatch = {
  /** The page was hidden. */
  hide(): void;
  /** How the live connection stands now. */
  link(now: TableLink): void;
  /** A listing is asked for; `hidden` says whether the page is hidden at that moment. */
  begin(hidden: boolean): Listing;
  /** The listing came back with `count` events; true when they are lived. */
  end(listing: Listing, hidden: boolean, count: number): boolean;
  /** The listing failed: what it was to settle is still to settle. */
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
