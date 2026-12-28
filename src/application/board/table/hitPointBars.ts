import type { BoardToken } from '../../../domain/board/BoardToken';
import { type HitPoints, type HpState, hpStateOf } from '../../../domain/board/hitPoints';
import { hitPointsOf } from './tokenHp';

export const HP_STATE_LABELS = {
  unhurt: 'Sin heridas',
  hurt: 'Con heridas',
  bloodied: 'Muy mal',
  down: 'Fuera de combate',
} as const satisfies Record<HpState, string>;

/** In pixels, a letter of a word under a token. */
const LETTER_PX = 6.2;

const SHORT_LABELS = {
  unhurt: 'Bien',
  hurt: 'Herida',
  bloodied: 'Grave',
  down: '0 PG',
} as const satisfies Record<HpState, string>;

/** Short where the whole would run over the next token. */
export const wordFor = (state: HpState, room: number): string => {
  const whole = HP_STATE_LABELS[state];
  return whole.length * LETTER_PX <= room ? whole : SHORT_LABELS[state];
};

/** State is all that someone who may not read the numbers is told. */
export type HpMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  state: HpState;
  numbers: HitPoints | null;
  text: string;
};

/** Unless `whole` (game master), numbers only for the party, even if others reached the screen. */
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

export const hpSummary = (marks: readonly HpMark[]): string =>
  marks.length === 0 ? '' : `Puntos de golpe: ${marks.map(({ text }) => text).join('; ')}.`;

/** 0 to 1; none at 0 or below. */
export const barFill = ({ current, max }: HitPoints): number => Math.max(0, current) / max;
