import type { BoardToken } from '../../domain/board/BoardToken';
import { canFight } from '../../domain/board/vitalStatus';

type FighterSide = 'party' | 'foe' | 'neutral';

/** A creature the game master may put in a combat. */
export type Fighter = {
  id: string;
  /** Its name, with its place among the others of the same name when there are several. */
  label: string;
  side: FighterSide;
};

/** Who may fight, as three lists: the party and the foes and neutrals in view start ticked, the ones out of sight do not. */
export type StartChoices = {
  party: readonly Fighter[];
  inView: readonly Fighter[];
  hidden: readonly Fighter[];
};

const isFighterSide = (side: BoardToken['side']): side is FighterSide =>
  side === 'party' || side === 'foe' || side === 'neutral';

/** Foes and neutrals the group makes out; everything else is the game master's secret. */
const inView = (token: BoardToken): boolean => token.visibleToParty && !token.hidden;

/** Names a list of tokens, telling apart the ones that share a name. */
function fightersOf(tokens: readonly (BoardToken & { side: FighterSide })[]): Fighter[] {
  const labels = tokens.map(({ label }) => label);
  const count = (label: string, upTo: number) =>
    labels.slice(0, upTo).filter((one) => one === label).length;
  return tokens.map(({ id, label, side }, at) => {
    const total = count(label, labels.length);
    return {
      id,
      side,
      label: total > 1 ? `${label} (${count(label, at + 1)} de ${total})` : label,
    };
  });
}

/** The tokens of the board sorted into who is offered and how. Scenery and the fallen are never offered. */
export function startChoices(tokens: readonly BoardToken[]): StartChoices {
  const eligible = tokens.filter(
    (token): token is BoardToken & { side: FighterSide } =>
      isFighterSide(token.side) && canFight(token),
  );
  const named = fightersOf(eligible);
  const pairs = eligible.map((token, at) => ({ token, fighter: named[at] as Fighter }));
  const pick = (keep: (token: BoardToken) => boolean): Fighter[] =>
    pairs.filter(({ token }) => keep(token)).map(({ fighter }) => fighter);
  return {
    party: pick((token) => token.side === 'party'),
    inView: pick((token) => token.side !== 'party' && inView(token)),
    hidden: pick((token) => token.side !== 'party' && !inView(token)),
  };
}

/** The ids that start ticked. */
export const startsTicked = ({ party, inView: seen }: StartChoices): string[] =>
  [...party, ...seen].map(({ id }) => id);

/** What goes to the server: the creatures ticked, and of the ones surprised only those that fight. */
export function startRequestOf(
  ticked: readonly string[],
  surprised: readonly string[],
): { tokenIds: string[]; surprised: string[] } {
  return { tokenIds: [...ticked], surprised: surprised.filter((id) => ticked.includes(id)) };
}
