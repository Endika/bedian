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

/** The remembered board while it is still on the table, else the first one, else none. */
export function chooseBoard(
  boards: readonly BoardSummary[],
  remembered: string | null,
): string | null {
  return boards.find((board) => board.id === remembered)?.id ?? boards[0]?.id ?? null;
}
