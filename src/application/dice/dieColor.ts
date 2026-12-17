export type DieColor = { id: string; label: string; body: string };

/** What a die is when its owner chose nothing, or chose a colour this version does not know. */
export const DEFAULT_DIE_COLOR: DieColor = { id: 'bone', label: 'Hueso', body: '#e8dcc0' };

/** The colours a person may choose for their dice, the default first. The database repeats the ids. */
export const DIE_COLORS: readonly DieColor[] = [
  DEFAULT_DIE_COLOR,
  { id: 'crimson', label: 'Carmesí', body: '#b3262e' },
  { id: 'orange', label: 'Naranja', body: '#d9680f' },
  { id: 'gold', label: 'Oro', body: '#d4a017' },
  { id: 'forest', label: 'Bosque', body: '#2f7d3b' },
  { id: 'teal', label: 'Turquesa', body: '#187476' },
  { id: 'azure', label: 'Azur', body: '#2563b8' },
  { id: 'violet', label: 'Violeta', body: '#6b3fa0' },
  { id: 'rose', label: 'Rosa', body: '#d6568b' },
  { id: 'slate', label: 'Pizarra', body: '#4a5568' },
  { id: 'onyx', label: 'Ónice', body: '#1c1c1f' },
];

const DARK_INK = '#1a140c';
const LIGHT_INK = '#fffaf0';

/** The colour a stored id stands for; anything else, a missing one included, is the default. */
export function dieColorOf(id: string | null | undefined): DieColor {
  return DIE_COLORS.find((color) => color.id === id) ?? DEFAULT_DIE_COLOR;
}

/** The last byte whose sRGB value is on the straight stretch of the curve (0.03928 of 255, rounded down). */
const LINEAR_BYTES = 10;

const channel = (hex: string, offset: number): number => {
  const byte = Number.parseInt(hex.slice(offset, offset + 2), 16);
  if (byte <= LINEAR_BYTES) return byte / 255 / 12.92;
  return ((byte / 255 + 0.055) / 1.055) ** 2.4;
};

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** The WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** The ink for the numbers on a die of this colour: whichever of the two reads better. */
export function inkOn(body: string): string {
  const [best] = [DARK_INK, LIGHT_INK].sort(
    (a, b) => contrastRatio(body, b) - contrastRatio(body, a),
  );
  return best as string;
}
