import type { Size } from '../editor/viewport';
import { type Box, LABEL_GAP, placeLabel } from './labelPlace';

/** Who a line is said by: a token of the board, or the character a person plays. */
export type Speaker = { token: string } | { person: string };

/** A line said at the table, with a key that is the same each time it is read. */
export type Utterance = { key: string; speaker: Speaker; text: string };

/** The part of a token that tells who speaks through it. */
export type Voice = { id: string; side: string; ownerId: string | null };

type Line = { key: string; tokenId: string; text: string };

export type Bubble = Line & { until: number };

/** What the board knows of the lines said: those it has read, those waiting their turn and those on screen. */
export type Book = {
  seen: ReadonlySet<string>;
  waiting: readonly Line[];
  showing: readonly Bubble[];
};

export const EMPTY_BOOK: Book = { seen: new Set(), waiting: [], showing: [] };

/** The most letters a bubble shows; the chat has the whole line. */
export const MAX_BUBBLE_CHARS = 140;

export const BASE_MS = 3000;
export const MS_PER_CHAR = 60;
export const MAX_MS = 9000;

/** What a bubble says: one line of text, cut with an ellipsis when it is long. */
export function bubbleText(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const letters = Array.from(flat);
  return letters.length <= MAX_BUBBLE_CHARS
    ? flat
    : `${letters
        .slice(0, MAX_BUBBLE_CHARS - 1)
        .join('')
        .trimEnd()}…`;
}

/** How long a bubble stays: a few seconds, more for more text, never more than `MAX_MS`. */
export function bubbleMs(text: string): number {
  return Math.min(MAX_MS, BASE_MS + MS_PER_CHAR * Array.from(text).length);
}

/** The token a speaker speaks through among those the viewer sees, or null when there is none. */
function tokenOf(speaker: Speaker, tokens: readonly Voice[]): string | null {
  if ('token' in speaker) {
    return tokens.some((token) => token.id === speaker.token) ? speaker.token : null;
  }
  return (
    tokens.find((token) => token.side === 'party' && token.ownerId === speaker.person)?.id ?? null
  );
}

/** Starts the lines of `utterances` as read without showing them: what was said before the board opened. */
export function know(book: Book, utterances: readonly Utterance[]): Book {
  return { ...book, seen: new Set([...book.seen, ...utterances.map(({ key }) => key)]) };
}

/**
 * Moves the book on to `now`: bubbles whose time is up go, and each speaker with none on screen
 * starts the next line it has waiting, so that one speaker's lines come one after another.
 */
export function advance(book: Book, now: number): Book {
  const showing = book.showing.filter(({ until }) => until > now);
  const busy = new Set(showing.map(({ tokenId }) => tokenId));
  const waiting: Line[] = [];
  for (const line of book.waiting) {
    if (busy.has(line.tokenId)) {
      waiting.push(line);
      continue;
    }
    busy.add(line.tokenId);
    const text = bubbleText(line.text);
    showing.push({ key: line.key, tokenId: line.tokenId, text, until: now + bubbleMs(text) });
  }
  return { seen: book.seen, waiting, showing };
}

/**
 * Takes in the lines not read before. One whose speaker is not among `tokens` (the ones the viewer
 * sees) is read all the same, and never shown late.
 */
export function hear(
  book: Book,
  utterances: readonly Utterance[],
  tokens: readonly Voice[],
  now: number,
): Book {
  const seen = new Set(book.seen);
  const news: Line[] = [];
  for (const { key, speaker, text } of utterances) {
    if (seen.has(key)) continue;
    seen.add(key);
    const tokenId = tokenOf(speaker, tokens);
    if (tokenId !== null) news.push({ key, tokenId, text });
  }
  return advance({ ...book, seen, waiting: [...book.waiting, ...news] }, now);
}

/** The bubbles to draw, each with the token that says it: those of tokens the viewer sees now. */
export function visibleBubbles<Token extends { id: string }>(
  book: Book,
  tokens: readonly Token[],
): readonly { bubble: Bubble; token: Token }[] {
  return book.showing.flatMap((bubble) => {
    const token = tokens.find(({ id }) => id === bubble.tokenId);
    return token ? [{ bubble, token }] : [];
  });
}

/** How long until a bubble is due to go, or null when none is showing. */
export function untilNext(book: Book, now: number): number | null {
  if (book.showing.length === 0) return null;
  return Math.max(0, Math.min(...book.showing.map(({ until }) => until)) - now);
}

const BUBBLE_MIN_WIDTH = 96;
const BUBBLE_MAX_WIDTH = 240;
const BUBBLE_PADDING = 24;
const CHAR_WIDTH = 7;
const LINE_HEIGHT = 18;

/** About how big a bubble comes out for its text, in pixels, to keep it inside the screen. */
export function bubbleSize(text: string): Size {
  const length = Array.from(text).length;
  const width = Math.max(
    BUBBLE_MIN_WIDTH,
    Math.min(BUBBLE_MAX_WIDTH, length * CHAR_WIDTH + BUBBLE_PADDING),
  );
  const lines = Math.ceil((length * CHAR_WIDTH) / (width - BUBBLE_PADDING));
  return { width, height: lines * LINE_HEIGHT + BUBBLE_PADDING };
}

const TAIL_EDGE = 14;

/**
 * Where a bubble goes over the token on `box` (screen pixels): centred above it, below when there is no
 * room, inside the screen, with the tail kept pointing at the token.
 */
export function bubblePlace(
  box: Box,
  size: Size,
  screen: Size,
): { x: number; y: number; below: boolean; tail: number } {
  const middle = box.x + box.width / 2;
  const at = placeLabel({ ...box, x: middle - size.width / 2 }, size, screen);
  return {
    ...at,
    below: at.y > box.y,
    tail: Math.max(TAIL_EDGE, Math.min(size.width - TAIL_EDGE, middle - at.x)),
  };
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * The top of each bubble once it is moved clear of those before it, so that two speakers side by side
 * do not hide each other: away from its token, up for one above it and down for one below.
 */
export function clearOfEachOther(bubbles: readonly (Box & { below: boolean })[]): number[] {
  const tops: number[] = [];
  for (const bubble of bubbles) {
    let y = bubble.y;
    for (const [before, top] of tops.entries()) {
      const placed = { ...(bubbles[before] as Box), y: top };
      if (!overlaps({ ...bubble, y }, placed)) continue;
      y = bubble.below
        ? placed.y + placed.height + LABEL_GAP
        : placed.y - bubble.height - LABEL_GAP;
    }
    tops.push(y);
  }
  return tops;
}
