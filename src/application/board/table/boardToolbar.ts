import type { PendingCast } from './pieces';

export const MAP_TOOLS_LABEL = 'Herramientas del mapa';

/** What the button to put the party on the board says, or null when every character is already there. */
export function castOffer(pending: readonly PendingCast[]): string | null {
  const count = pending.reduce((sum, { pieces }) => sum + pieces.length, 0);
  return count === 0 ? null : `Colocar personajes (${count})`;
}

/** The row of map tools is shut until asked for, but never hides a tool that is in use. */
export function mapToolsShown(asked: boolean, inUse: readonly boolean[]): boolean {
  return asked || inUse.some(Boolean);
}
