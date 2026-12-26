import type { Size } from '../editor/viewport';
import { type Box, LABEL_GAP, placeLabel } from './labelPlace';

export type Speaker = { token: string } | { person: string };

/** `key` is the same on every read. */
export type Utterance = { key: string; speaker: Speaker; text: string };

export type Voice = { id: string; side: string; ownerId: string | null };

type Line = { key: string; tokenId: string; text: string };

export type Bubble = Line & { until: number };

export type Book = {
  seen: ReadonlySet<string>;
  waiting: readonly Line[];
  showing: readonly Bubble[];
};

export const EMPTY_BOOK: Book = { seen: new Set(), waiting: [], showing: [] };

export const MAX_BUBBLE_CHARS = 140;

export const BASE_MS = 3000;
export const MS_PER_CHAR = 60;
export const MAX_MS = 9000;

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

export function bubbleMs(text: string): number {
  return Math.min(MAX_MS, BASE_MS + MS_PER_CHAR * Array.from(text).length);
}

function tokenOf(speaker: Speaker, tokens: readonly Voice[]): string | null {
  if ('token' in speaker) {
    return tokens.some((token) => token.id === speaker.token) ? speaker.token : null;
  }
  return (
    tokens.find((token) => token.side === 'party' && token.ownerId === speaker.person)?.id ?? null
  );
}

/** Marks as read without showing: said before the board opened. */
export function know(book: Book, utterances: readonly Utterance[]): Book {
  return { ...book, seen: new Set([...book.seen, ...utterances.map(({ key }) => key)]) };
}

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

/** A line whose speaker the viewer does not see is read all the same, never shown late. */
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

export function visibleBubbles<Token extends { id: string }>(
  book: Book,
  tokens: readonly Token[],
): readonly { bubble: Bubble; token: Token }[] {
  return book.showing.flatMap((bubble) => {
    const token = tokens.find(({ id }) => id === bubble.tokenId);
    return token ? [{ bubble, token }] : [];
  });
}

export function untilNext(book: Book, now: number): number | null {
  if (book.showing.length === 0) return null;
  return Math.max(0, Math.min(...book.showing.map(({ until }) => until)) - now);
}

const BUBBLE_MIN_WIDTH = 96;
const BUBBLE_MAX_WIDTH = 240;
const BUBBLE_PADDING = 24;
const CHAR_WIDTH = 7;
const LINE_HEIGHT = 18;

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
