import type { BoardToken } from '../../../domain/board/BoardToken';
import { barShares, barText } from '../../../domain/board/tokenBars';
import { type BarColors, inkOn } from '../../../domain/campaign/barColors';

/** One bar of a token as it is drawn: its colour, how much of its length each part takes and what it says. */
export type BarDrawing = {
  place: number;
  color: string;
  /** The colour of the numbers over the bar, the one that reads best on `color`. */
  ink: string;
  left: number;
  extra: number;
  /** «15/10 (+5)». */
  numbers: string;
  /** The bar in words, for those who cannot see it. */
  text: string;
};

/** The bars of a token that are drawn: those the table was told of, in the order of their places. */
export type BarMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  /** Whether the hit points bar is drawn at the foot of the token, so these go above it. */
  aboveHp: boolean;
  bars: BarDrawing[];
};

/**
 * The marks of the tokens that carry bars. The server only sends a person the bars that are theirs or
 * are shown to the table, so every bar that arrives is drawn; `withHp` holds the tokens that also draw a hit points bar.
 */
export function barMarks(
  tokens: readonly BoardToken[],
  colors: BarColors,
  withHp: ReadonlySet<string>,
): BarMark[] {
  return tokens.flatMap(({ id, x, y, size, bars }) => {
    const drawings = bars.flatMap((bar, place) => {
      if (bar === null) return [];
      const color = colors[place] as string;
      const { left, extra } = barShares(bar);
      const numbers = barText(bar);
      return [
        { place, color, ink: inkOn(color), left, extra, numbers, text: `${bar.name} ${numbers}` },
      ];
    });
    return drawings.length === 0
      ? []
      : [{ id, x, y, size, aboveHp: withHp.has(id), bars: drawings }];
  });
}

/** The bars of the tokens in words, for the summary of the board; empty when there are none to tell. */
export const barsSummary = (marks: readonly BarMark[], tokens: readonly BoardToken[]): string => {
  const labels = new Map(tokens.map(({ id, label }) => [id, label]));
  return marks.length === 0
    ? ''
    : `Barras: ${marks.map((mark) => `${labels.get(mark.id)}: ${mark.bars.map(({ text }) => text).join(', ')}`).join('; ')}.`;
};
