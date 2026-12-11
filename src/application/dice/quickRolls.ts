export type QuickRoll = { label: string; spec: string; name: string };

const SIDES = [4, 6, 8, 10, 12, 20, 100] as const;

export const QUICK_DICE: readonly QuickRoll[] = SIDES.map((sides) => ({
  label: `d${sides}`,
  spec: `1d${sides}`,
  name: `Tirar un d${sides}`,
}));

export const ADVANTAGE: QuickRoll = {
  label: 'Ventaja',
  spec: '2d20kh1',
  name: 'Tirar con ventaja: dos d20, te quedas con el más alto',
};

export const DISADVANTAGE: QuickRoll = {
  label: 'Desventaja',
  spec: '2d20kl1',
  name: 'Tirar con desventaja: dos d20, te quedas con el más bajo',
};

/** The longest purpose the server accepts. */
export const PURPOSE_MAX_LENGTH = 80;

export const DEFAULT_PURPOSE_LABEL = 'Tirada libre';

/** The sides of the first dice term of a notation, for the die that shakes while the server answers. */
export function firstSides(notation: string): number {
  const match = /d(%|\d+)/i.exec(notation);
  if (!match) return 20;
  return match[1] === '%' ? 100 : Number(match[1]);
}
