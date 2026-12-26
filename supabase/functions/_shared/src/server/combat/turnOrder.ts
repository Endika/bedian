// Generated from src/server/combat/turnOrder.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { CombatantRow, StoredCombat } from './ports.ts';
import { isDying, isUp } from './standing.ts';

export type Member = { token: BoardToken; row: CombatantRow };

export type Slot = {
  position: number;
  members: Member[];
  tokens: BoardToken[];
};

export type Stop = { round: number; slot: Slot };

/** Slots with no creature left on the board are left out. */
export function slotsOf(combat: StoredCombat, board: LoadedBoard): Slot[] {
  const members = new Map<number, Member[]>();
  for (const row of combat.combatants) {
    const token = board.tokens.find(({ id }) => id === row.tokenId);
    if (token) members.set(row.position, [...(members.get(row.position) ?? []), { token, row }]);
  }
  return [...members]
    .map(([position, inSlot]) => {
      const sorted = inSlot.sort((a, b) => a.token.id.localeCompare(b.token.id));
      return { position, members: sorted, tokens: sorted.map(({ token }) => token) };
    })
    .sort((a, b) => a.position - b.position);
}

export const acts = (slot: Slot): boolean => slot.tokens.some(isUp);

export const hasDying = (slot: Slot): boolean => slot.tokens.some(isDying);

/** Allies with no sheet, creature or hit points can do nothing in their turn. */
export const hasNothingToPlay = ({ members }: Slot): boolean =>
  members.length > 0 &&
  members.every(
    ({ token, row }) =>
      row.controller === 'gm' &&
      token.side === 'party' &&
      token.characterId === null &&
      token.monsterId === null &&
      token.hpCurrent === null,
  );

/** Player characters fight but none is up, and the turn is not one of theirs. */
export function playersAreDown(combat: StoredCombat, board: LoadedBoard): boolean {
  const theirs = combat.combatants.filter(({ controller }) => controller === 'player');
  const standing = theirs.some(({ tokenId }) =>
    board.tokens.some((token) => token.id === tokenId && isUp(token)),
  );
  return (
    theirs.length > 0 && !standing && !theirs.some(({ position }) => position === combat.position)
  );
}

export const hasStandingFoe = (slots: readonly Slot[]): boolean =>
  slots.some(({ tokens }) => tokens.some((token) => token.side === 'foe' && isUp(token)));

/** The next round's first stop may be this very slot. */
export function nextStop(
  slots: readonly Slot[],
  round: number,
  position: number,
): Stop | undefined {
  const takesTurn = (slot: Slot) => acts(slot) || hasDying(slot);
  const later = slots.find((slot) => slot.position > position && takesTurn(slot));
  if (later) return { round, slot: later };
  const first = slots.find(takesTurn);
  return first && { round: round + 1, slot: first };
}

/** Empty when all its creatures left the board. */
export const currentSlot = (combat: StoredCombat, board: LoadedBoard): Slot =>
  slotsOf(combat, board).find(({ position }) => position === combat.position) ?? {
    position: combat.position,
    members: [],
    tokens: [],
  };
