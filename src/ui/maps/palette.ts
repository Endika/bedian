import type { Palette } from './drawMap';

/** Each colour of the canvas as CSS: the design tokens where there is one, light-dark pairs where there is not (the grid lines are 3:1 against the paper in both themes, WCAG 1.4.11). */
const SOURCES: Readonly<Record<keyof Palette, string>> = {
  paper: 'var(--color-panel)',
  grid: 'light-dark(#8a7a58, #807768)',
  ink: 'var(--color-text)',
  accent: 'var(--color-focus)',
  difficult: 'light-dark(#e3d3a0, #4d4533)',
  water: 'light-dark(#b9d4dc, #2b4a58)',
  impassable: 'light-dark(#7a6e58, #8a7f69)',
};

/**
 * The colours the canvas draws with, as the page shows them now (so they follow the theme). A canvas does
 * not read CSS variables, so a probe element lets the browser resolve each one to a plain colour.
 */
export function readPalette(host: HTMLElement): Palette {
  const probe = document.createElement('span');
  probe.hidden = true;
  host.append(probe);
  const palette = {} as Palette;
  for (const name of Object.keys(SOURCES) as (keyof Palette)[]) {
    probe.style.color = SOURCES[name];
    palette[name] = getComputedStyle(probe).color;
  }
  probe.remove();
  return palette;
}
