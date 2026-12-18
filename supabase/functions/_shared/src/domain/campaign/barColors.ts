// Generated from src/domain/campaign/barColors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The colours of the three bars of a token at a table, as lowercase `#rrggbb`: the first, second and third bar. */
export type BarColors = readonly [string, string, string];

/** Red, green and blue, until the game master of a table chooses others. */
export const DEFAULT_BAR_COLORS: BarColors = ['#c93c3c', '#3f9d57', '#3b78d4'];

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Whether `value` is a colour the database accepts: lowercase `#rrggbb`, as a colour picker gives it. */
export const isBarColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);

/** Whether `value` is the three colours of a table. */
export const isBarColors = (value: unknown): value is BarColors =>
  Array.isArray(value) && value.length === 3 && value.every(isBarColor);

/** The colours with the one of the bar in `place` (0 to 2) changed. */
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

/** Where the contrast with black and with white is the same, as the relative luminance of the WCAG. */
const EVEN_LUMINANCE = 0.179;

/** The ink to write over `color` so that it reads best: black on a light colour and white on a dark one. */
export function inkOn(color: string): '#000000' | '#ffffff' {
  const luminance =
    0.2126 * channel(color, 1) + 0.7152 * channel(color, 3) + 0.0722 * channel(color, 5);
  // Stryker disable next-line EqualityOperator: equivalent, no colour has exactly the luminance of the threshold
  return luminance > EVEN_LUMINANCE ? '#000000' : '#ffffff';
}
