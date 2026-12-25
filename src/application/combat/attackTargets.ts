import type { BoardToken } from '../../domain/board/BoardToken';
import { statusOf } from '../../domain/board/vitalStatus';
import { type DistanceUnit, distanceText } from '../../domain/campaign/distanceUnit';
import { ALLY_WORD, SIDE_WORDS } from './combatTexts';

/** The feet between the nearest cells of two creatures, a diagonal costing as much as a straight step. */
export function distanceFeet(a: BoardToken, b: BoardToken, cellFeet: number): number {
  const across = (from: number, size: number, to: number, toSize: number) =>
    Math.max(0, to - (from + size - 1), from - (to + toSize - 1));
  return cellFeet * Math.max(across(a.x, a.size, b.x, b.size), across(a.y, a.size, b.y, b.size));
}

export type TargetChoice = {
  id: string;
  name: string;
  label: string;
  feet: number;
  /** Of the side of the actor: hitting it takes a second choice. */
  allied: boolean;
};

/** What a creature must be for a feature that touches it. */
export type Touch = 'hurt' | 'poisoned';

const TOUCH_FEET = 5;

const FITS: Readonly<Record<Touch, (token: BoardToken) => boolean>> = {
  hurt: ({ hpCurrent, hpMax }) => hpCurrent === null || hpMax === null || hpCurrent < hpMax,
  poisoned: ({ conditions }) => conditions.includes('poisoned'),
};

/** Those that are no foe that it can touch and that need it, itself the first and then the nearest. */
export function touchChoices(
  actor: BoardToken,
  tokens: readonly BoardToken[],
  cellFeet: number,
  touch: Touch,
): TargetChoice[] {
  return tokens
    .filter(
      (token) =>
        (token.side === 'party' || token.side === 'neutral') &&
        statusOf(token) !== 'dead' &&
        FITS[touch](token),
    )
    .map((token) => ({ token, feet: distanceFeet(actor, token, cellFeet) }))
    .filter(({ feet }) => feet <= TOUCH_FEET)
    .sort(
      (a, b) =>
        Number(b.token.id === actor.id) - Number(a.token.id === actor.id) ||
        a.token.label.localeCompare(b.token.label, 'es'),
    )
    .map(({ token: { id, label, hpCurrent, hpMax }, feet }) => ({
      id,
      name: label,
      label: hpCurrent === null || hpMax === null ? label : `${label} (${hpCurrent}/${hpMax} PG)`,
      feet,
      allied: true,
    }));
}

const isDown = (token: BoardToken): boolean =>
  token.hpState === 'down' || (token.hpCurrent !== null && token.hpCurrent <= 0);

/** 0 for those of the other side, 1 for the neutral ones, 2 for those of the actor's own side. */
const rankOf = (actor: BoardToken, token: BoardToken): 0 | 1 | 2 => {
  if (token.side === (actor.side === 'party' ? 'foe' : 'party')) return 0;
  return token.side === 'neutral' ? 1 : 2;
};

const WORDS = [null, SIDE_WORDS.neutral, ALLY_WORD] as const;

/**
 * The creatures in view that `actor` may attack: any but itself, the fallen and scenery. Those of the other
 * side come first, then the neutral ones and then the actor's own side, the nearest first in each group,
 * and all but the first say what they are in words. The board is the viewer's, so a creature they do not see is not here.
 */
export function targetChoices(
  actor: BoardToken,
  tokens: readonly BoardToken[],
  unit: DistanceUnit,
  cellFeet: number,
): TargetChoice[] {
  return tokens
    .filter((token) => token.id !== actor.id && token.side !== 'ambient' && !isDown(token))
    .map((token) => {
      const rank = rankOf(actor, token);
      const feet = distanceFeet(actor, token, cellFeet);
      const word = WORDS[rank];
      return {
        rank,
        choice: {
          id: token.id,
          name: token.label,
          label: `${token.label}${word === null ? '' : ` (${word})`}, a ${distanceText(feet, unit)}`,
          feet,
          allied: rank === 2,
        },
      };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.choice.feet - b.choice.feet ||
        a.choice.name.localeCompare(b.choice.name, 'es'),
    )
    .map(({ choice }) => choice);
}
