// Generated from src/server/combat/turnOrder.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { CombatantRow, StoredCombat } from './ports.ts';
import { isDying, isUp } from './standing.ts';

export type Member = { token: BoardToken; row: CombatantRow };

/** One slot of the order with its creatures that are on the board, in the order of their ids. */
export type Slot = {
  position: number;
  members: Member[];
  tokens: BoardToken[];
};

/** The turn that comes next: the round it is in and the slot that has it. */
export type Stop = { round: number; slot: Slot };

/** The slots of the order, from the first, each with the creatures that are still on the board; a slot with none is left out. */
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

/** A slot takes its turn if any of its creatures is on its feet. */
export const acts = (slot: Slot): boolean => slot.tokens.some(isUp);

/** A slot that is not up but has a character rolling death saves still has a turn: its saving throw. */
export const hasDying = (slot: Slot): boolean => slot.tokens.some(isDying);

/**
 * Whether a slot is only allies of the group that the rules know nothing of: no sheet, no creature and no hit points,
 * so there is nothing they could do in their turn.
 */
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

/**
 * Whether the fight goes on without anybody who plays it: characters of players fight in it, none of them is on its
 * feet, and the turn is not one of theirs.
 */
export function playersAreDown(combat: StoredCombat, board: LoadedBoard): boolean {
  const theirs = combat.combatants.filter(({ controller }) => controller === 'player');
  const standing = theirs.some(({ tokenId }) =>
    board.tokens.some((token) => token.id === tokenId && isUp(token)),
  );
  return (
    theirs.length > 0 && !standing && !theirs.some(({ position }) => position === combat.position)
  );
}

/** Whether a foe is still on its feet, which is what keeps a combat going. */
export const hasStandingFoe = (slots: readonly Slot[]): boolean =>
  slots.some(({ tokens }) => tokens.some((token) => token.side === 'foe' && isUp(token)));

/**
 * The next slot that has a turn after the one at (`round`, `position`), looking at the rest of this round and then
 * at the next, whose first stop may be this very slot; none when no slot has one. The slots in between that
 * cannot act (fallen, dead, stable or off the board) are passed over.
 */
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

/** The slot the turn is on; an empty one when every creature of it has left the board. */
export const currentSlot = (combat: StoredCombat, board: LoadedBoard): Slot =>
  slotsOf(combat, board).find(({ position }) => position === combat.position) ?? {
    position: combat.position,
    members: [],
    tokens: [],
  };
