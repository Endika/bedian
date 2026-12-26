import type { BoardToken } from '../../domain/board/BoardToken';
import { canFight } from '../../domain/board/vitalStatus';

type FighterSide = 'party' | 'foe' | 'neutral';

export type Fighter = {
  id: string;
  label: string;
  side: FighterSide;
};

/** Party, and foes and neutrals in view, start ticked; those out of sight do not. */
export type StartChoices = {
  party: readonly Fighter[];
  inView: readonly Fighter[];
  hidden: readonly Fighter[];
};

const isFighterSide = (side: BoardToken['side']): side is FighterSide =>
  side === 'party' || side === 'foe' || side === 'neutral';

/** The rest is the game master's secret. */
const inView = (token: BoardToken): boolean => token.visibleToParty && !token.hidden;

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

/** Scenery and the fallen are never offered. */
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

export const startsTicked = ({ party, inView: seen }: StartChoices): string[] =>
  [...party, ...seen].map(({ id }) => id);

/** Surprised ones only if they fight. */
export function startRequestOf(
  ticked: readonly string[],
  surprised: readonly string[],
): { tokenIds: string[]; surprised: string[] } {
  return { tokenIds: [...ticked], surprised: surprised.filter((id) => ticked.includes(id)) };
}
