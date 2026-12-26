import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { CampaignRole } from '../../campaign/CampaignAccess';
import type { Side } from './nearDoors';

export const mayMove = (token: BoardToken, userId: string, role: CampaignRole | null): boolean =>
  role === 'gm' || token.ownerId === userId;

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

export const arrowStep = (key: string) => STEPS.get(key) ?? null;

/** Reading order, wrapping; `step` -1 goes back. None current: the first (or last). */
export function nextToken<T extends Cell>(
  tokens: readonly (T & { id: string })[],
  currentId: string | null,
  direction: 1 | -1,
): T | null {
  if (tokens.length === 0) return null;
  const ordered = [...tokens].sort((a, b) => a.y - b.y || a.x - b.x);
  const index = ordered.findIndex((token) => token.id === currentId);
  if (index === -1) return (direction === 1 ? ordered[0] : ordered.at(-1)) as T;
  return ordered[(index + direction + ordered.length) % ordered.length] as T;
}
