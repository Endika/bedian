import type { BoardToken } from '../../domain/board/BoardToken';
import type { CombatView } from './CombatGateway';
import { resourcesOf } from './resourcesOf';

/** A creature whose reaction the person may keep for something else, and whether it is kept. */
export type ReactionSwitch = { tokenId: string; name: string; held: boolean };

export type ReactionInputs = {
  /** The tokens of the board the person looks at. */
  tokens: readonly BoardToken[];
  isGm: boolean;
};

/**
 * The creatures of the order whose reaction the person decides, in the order of the turns, in turn or not: the ones
 * they control, or every one the server tells the resources of when they are the game master.
 */
export function reactionSwitches(
  combat: CombatView | null,
  { tokens, isGm }: ReactionInputs,
): ReactionSwitch[] {
  if (combat === null) return [];
  return combat.entries.flatMap((entry) =>
    entry.mine || isGm
      ? entry.tokenIds.flatMap((tokenId) => {
          const token = tokens.find(({ id }) => id === tokenId);
          const left = resourcesOf(entry, tokenId);
          return token && left ? [{ tokenId, name: token.label, held: left.holdReaction }] : [];
        })
      : [],
  );
}

/** The one the switch of the bar shows: the creature selected on the board when it is among them, else the one that acts, else the first. */
export function switchFor(
  switches: readonly ReactionSwitch[],
  selectedId: string | null,
  actingId: string | null,
): ReactionSwitch | null {
  const among = (id: string | null) => switches.find(({ tokenId }) => tokenId === id);
  return among(selectedId) ?? among(actingId) ?? switches[0] ?? null;
}
