import type { BoardToken } from '../../../domain/board/BoardToken';
import { barShares, barText } from '../../../domain/board/tokenBars';
import { type BarColors, inkOn } from '../../../domain/campaign/barColors';

export type BarDrawing = {
  place: number;
  color: string;
  ink: string;
  left: number;
  extra: number;
  numbers: string;
  text: string;
};

export type BarMark = {
  id: string;
  x: number;
  y: number;
  size: number;
  aboveHp: boolean;
  bars: BarDrawing[];
};

/** The server only sends bars the person may see, so all are drawn. */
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

export const barsSummary = (marks: readonly BarMark[], tokens: readonly BoardToken[]): string => {
  const labels = new Map(tokens.map(({ id, label }) => [id, label]));
  return marks.length === 0
    ? ''
    : `Barras: ${marks.map((mark) => `${labels.get(mark.id)}: ${mark.bars.map(({ text }) => text).join(', ')}`).join('; ')}.`;
};
