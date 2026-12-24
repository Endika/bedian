import type { BoardToken } from '../../../domain/board/BoardToken';
import { type HitPoints, type HpState, hpStateOf } from '../../../domain/board/hitPoints';
import { hitPointsOf } from './tokenHp';

export const HP_STATE_LABELS = {
  unhurt: 'Sin heridas',
  hurt: 'Con heridas',
  bloodied: 'Muy mal',
  down: 'Fuera de combate',
} as const satisfies Record<HpState, string>;

/**
 * What is drawn of the hit points of a token: its numbers where the person may read them and always
 * its state, which is all anyone else is told.
 */
export type HpMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  state: HpState;
  numbers: HitPoints | null;
  /** The mark in words, for those who cannot see it. */
  text: string;
};

/**
 * The marks of the tokens that have hit points to show. The game master, looking at the whole board, reads the
 * numbers of every token; anyone else reads those of the party and only the state of the rest, even
 * if the numbers of another reached the screen.
 */
export function hpMarks(tokens: readonly BoardToken[], whole: boolean): HpMark[] {
  return tokens.flatMap((token) => {
    const held = hitPointsOf(token);
    const state = held === null ? token.hpState : hpStateOf(held.current, held.max);
    if (state === null) return [];
    const numbers = whole || token.side === 'party' ? held : null;
    const { id, x, y, size } = token;
    return [
      {
        id,
        x,
        y,
        size,
        state,
        numbers,
        text: `${token.label}: ${numbers ? `${numbers.current} de ${numbers.max} PG, ` : ''}${HP_STATE_LABELS[state].toLowerCase()}`,
      },
    ];
  });
}

/** The hit points of the tokens in words, for the summary of the board; empty when there are none to tell. */
export const hpSummary = (marks: readonly HpMark[]): string =>
  marks.length === 0 ? '' : `Puntos de golpe: ${marks.map(({ text }) => text).join('; ')}.`;

/** How much of its bar is full: what is left of the maximum, none at 0 or below. */
export const barFill = ({ current, max }: HitPoints): number => Math.max(0, current) / max;
