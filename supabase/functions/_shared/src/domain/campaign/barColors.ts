// Generated from src/domain/campaign/barColors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isHexColor } from '../shared/hexColor.ts';

export type BarColors = readonly [string, string, string];

export const DEFAULT_BAR_COLORS: BarColors = ['#c93c3c', '#3f9d57', '#3b78d4'];

export const isBarColors = (value: unknown): value is BarColors =>
  Array.isArray(value) && value.length === 3 && value.every(isHexColor);

export const withBarColor = (
  [first, second, third]: BarColors,
  place: number,
  color: string,
): BarColors => [
  place === 0 ? color : first,
  place === 1 ? color : second,
  place === 2 ? color : third,
];

const channel = (color: string, from: number): number => {
  const value = Number.parseInt(color.slice(from, from + 2), 16) / 255;
  // Stryker disable next-line EqualityOperator: equivalent, no byte divided by 255 is exactly 0.04045
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/** The WCAG relative luminance with the same contrast against black and white. */
const EVEN_LUMINANCE = 0.179;

export function inkOn(color: string): '#000000' | '#ffffff' {
  const luminance =
    0.2126 * channel(color, 1) + 0.7152 * channel(color, 3) + 0.0722 * channel(color, 5);
  // Stryker disable next-line EqualityOperator: equivalent, no colour has exactly the luminance of the threshold
  return luminance > EVEN_LUMINANCE ? '#000000' : '#ffffff';
}
