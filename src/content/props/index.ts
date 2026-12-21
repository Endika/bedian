/** Every file of the folder by its path, as the text of the svg. */
// Stryker disable all: Vite reads the glob's arguments as literals at build time, so a mutant of them does not parse
const FILES = import.meta.glob<string>('./*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
// Stryker restore all

/** The text of the svg of a prop's drawing, or undefined when there is none. */
export const propIconSvg = (icon: string): string | undefined => FILES[`./${icon}.svg`];

/** The drawing of a prop as an image address, for an `img`; undefined when there is none. */
export function propIconUrl(icon: string): string | undefined {
  const svg = propIconSvg(icon);
  return svg === undefined ? undefined : `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
