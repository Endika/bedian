import type { BoardSummary } from '../BoardGateway';

export const rememberedBoardKey = (campaignId: string): string =>
  `bedian.table.board.v1.${campaignId}`;

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

/** The board the person had open last time at that table, or null when there is none or the browser refuses. */
export function readRememberedBoard(
  storage: ReadStorage | null,
  campaignId: string,
): string | null {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch gives the same null
  if (storage === null) return null;
  try {
    return storage.getItem(rememberedBoardKey(campaignId));
  } catch {
    return null;
  }
}

/** Keeps the board for next time; a browser that refuses is no reason to stop. */
export function rememberBoard(
  storage: WriteStorage | null,
  campaignId: string,
  boardId: string,
): void {
  // Stryker disable next-line ConditionalExpression: equivalent, a null storage throws below and the catch ignores it
  if (storage === null) return;
  try {
    storage.setItem(rememberedBoardKey(campaignId), boardId);
  } catch {
    // Nothing to do: the choice is only a convenience.
  }
}

/**
 * The board the table opens. The game master gets the remembered one while it is still on the table,
 * else the one the group plays on, else the first. A player gets the one the group plays on and no
 * other, whatever they remember: none when there is none.
 */
export function chooseBoard(
  boards: readonly BoardSummary[],
  remembered: string | null,
  isGm: boolean,
): string | null {
  const active = boards.find((board) => board.active);
  if (!isGm) return active?.id ?? null;
  return boards.find((board) => board.id === remembered)?.id ?? (active ?? boards[0])?.id ?? null;
}

/**
 * The board the game master should move to when the list of boards is read again, or null to stay.
 * When the group moved to another board and the game master was looking at the one it left, they go
 * with the group; whoever was looking at some other board stays there.
 */
export function boardToFollow(
  before: readonly BoardSummary[],
  after: readonly BoardSummary[],
  picked: string | null,
): string | null {
  const left = before.find((board) => board.active)?.id;
  const now = after.find((board) => board.active)?.id;
  if (now === undefined || left === now) return null;
  return chooseBoard(before, picked, true) === left ? now : null;
}
