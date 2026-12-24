import { MAX_PASTED_TOKENS } from '../../../domain/board/BoardToken';
import type { Formation } from '../../../domain/board/formation';
import { SIZE_CATEGORIES, TOKEN_SIDES } from '../../../domain/board/GridMap';
import {
  boolean,
  integer,
  list,
  literal,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../../../domain/shared/schema';

/** The tokens the game master copied or cut, and for a cut where they stand until they are pasted. */
export type Clipboard = {
  formation: Formation;
  /** The board and the tokens to take off it once the paste has worked; none for a copy. */
  cut: { boardId: string; tokenIds: string[] } | null;
};

/**
 * The tokens of a board that stand in the way of a paste. The ones a cut is taking away from this very
 * board are not: they go once the paste has worked, and the formation may be put on their cells.
 */
export function standingAfterCut<T extends { id: string }>(
  tokens: readonly T[],
  cut: Clipboard['cut'],
  boardId: string,
): readonly T[] {
  return cut?.boardId === boardId ? tokens.filter(({ id }) => !cut.tokenIds.includes(id)) : tokens;
}

/** One clipboard per table: another campaign has other people to own tokens, so its tokens are not pasted here. */
export const clipboardKey = (campaignId: string): string =>
  `bedian.table.clipboard.v5.${campaignId}`;

const formationToken = shape({
  label: string,
  side: literal(...TOKEN_SIDES),
  category: literal(...SIZE_CATEGORIES),
  ambientScript: nullable(string),
  monsterId: nullable(string),
  defaultPortrait: nullable(string),
  speedFeet: integer,
  hidden: boolean,
  noticeDc: nullable(integer),
  ownerId: nullable(string),
  characterId: nullable(string),
  dx: integer,
  dy: integer,
});

const clipboard: Parser<Clipboard> = shape({
  formation: list(formationToken),
  cut: nullable(shape({ boardId: string, tokenIds: list(string) })),
});

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem' | 'removeItem'>;

/** What the browser kept for this table, or null when it kept nothing, something that is no clipboard, or refuses to say. */
export function readClipboard(storage: ReadStorage | null, campaignId: string): Clipboard | null {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch gives the same null
  if (storage === null) return null;
  try {
    const read = readOrNull(
      clipboard,
      JSON.parse(String(storage.getItem(clipboardKey(campaignId)))),
    );
    return read && read.formation.length >= 1 && read.formation.length <= MAX_PASTED_TOKENS
      ? read
      : null;
  } catch {
    return null;
  }
}

/** Keeps the clipboard for the tab, or forgets it when there is none; a browser that refuses is no reason to stop. */
export function writeClipboard(
  storage: WriteStorage | null,
  campaignId: string,
  value: Clipboard | null,
): void {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch ignores it
  if (storage === null) return;
  try {
    const key = clipboardKey(campaignId);
    if (value) storage.setItem(key, JSON.stringify(value));
    else storage.removeItem(key);
  } catch {
    // Nothing to do: the clipboard is only a convenience.
  }
}
