import type { BoardSummary } from '../BoardGateway';

export const rememberedBoardKey = (campaignId: string): string =>
  `bedian.table.board.v1.${campaignId}`;

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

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
    // The choice is only a convenience.
  }
}

/**
 * A player gets the group's board and no other; the game master the remembered one, else the
 * group's, else the first.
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

/** A game master watching the board the group left goes with it; on another board they stay. */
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
