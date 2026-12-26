import type { PendingCast } from './pieces';

export const MAP_TOOLS_LABEL = 'Herramientas del mapa';

export function castOffer(pending: readonly PendingCast[]): string | null {
  const count = pending.reduce((sum, { pieces }) => sum + pieces.length, 0);
  return count === 0 ? null : `Colocar personajes (${count})`;
}

/** Shut until asked for, but never hides a tool in use. */
export function mapToolsShown(asked: boolean, inUse: readonly boolean[]): boolean {
  return asked || inUse.some(Boolean);
}
