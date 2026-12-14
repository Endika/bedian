import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Side } from './nearDoors';

/** Whether the person may move the token: the game master any, a player their own. */
export const mayMove = (token: BoardToken, userId: string, role: CampaignRole | null): boolean =>
  role === 'gm' || token.ownerId === userId;

/** The token that covers a cell, as the last one drawn there. */
export function tokenAt<T extends Cell & { size: number }>(
  tokens: readonly T[],
  cell: Cell,
): T | null {
  const covering = tokens.filter(
    (token) =>
      cell.x >= token.x &&
      cell.x < token.x + token.size &&
      cell.y >= token.y &&
      cell.y < token.y + token.size,
  );
  return covering.at(-1) ?? null;
}

const STEPS: ReadonlyMap<string, { dx: number; dy: number; side: Side }> = new Map([
  ['ArrowUp', { dx: 0, dy: -1, side: 'up' }],
  ['ArrowDown', { dx: 0, dy: 1, side: 'down' }],
  ['ArrowLeft', { dx: -1, dy: 0, side: 'left' }],
  ['ArrowRight', { dx: 1, dy: 0, side: 'right' }],
]);

/** The one cell step that an arrow key asks for, or null for any other key. */
export const arrowStep = (key: string) => STEPS.get(key) ?? null;
