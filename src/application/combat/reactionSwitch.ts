import type { BoardToken } from '../../domain/board/BoardToken';
import type { CombatView } from './CombatGateway';
import { resourcesOf } from './resourcesOf';

export type ReactionSwitch = { tokenId: string; name: string; held: boolean };

export type ReactionInputs = {
  tokens: readonly BoardToken[];
  isGm: boolean;
};

/** In turn order: those they control, or for the game master all with resources told. */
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

export function switchFor(
  switches: readonly ReactionSwitch[],
  selectedId: string | null,
  actingId: string | null,
): ReactionSwitch | null {
  const among = (id: string | null) => switches.find(({ tokenId }) => tokenId === id);
  return among(selectedId) ?? among(actingId) ?? switches[0] ?? null;
}
