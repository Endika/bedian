import type { Palette } from './drawContext';

/**
 * Each colour of the canvas as CSS: the design tokens where there is one, light-dark pairs where there is
 * not. By day the map is parchment, by night warm charcoal flagstones. Grid, walls, marks and rings are at least 3:1 against
 * the ground they sit on in both themes (WCAG 1.4.11), and the text of the chips 4.5:1. The edge of a
 * token is light by night, so that a dark ring of blood red still stands 3:1 off the charcoal.
 */
const SOURCES: Readonly<Record<keyof Palette, string>> = {
  ground: 'light-dark(#ecdfbe, #221f1c)',
  groundLight: 'light-dark(#fff9e6, #2f2a25)',
  groundDark: 'light-dark(#a48b5e, #14120f)',
  grid: 'light-dark(#85734f, #857a6c)',
  ink: 'var(--color-text)',
  paper: 'light-dark(#faf3e0, #1c1916)',
  wall: 'light-dark(#241c13, #e6dcc7)',
  wallCase: 'light-dark(#f7eed6, #0e0c0a)',
  door: 'light-dark(#7a4a1e, #b9874f)',
  glass: 'light-dark(#25627f, #8fc7e0)',
  accent: 'var(--color-focus)',
  gold: 'light-dark(#8a6508, #e3bb52)',
  difficult: 'light-dark(#dcc996, #4a4434)',
  difficultDetail: 'light-dark(#5e4e2c, #c1b087)',
  water: 'light-dark(#a6c9d4, #20404d)',
  waterDeep: 'light-dark(#5b90a3, #0d222b)',
  waterDetail: 'light-dark(#1b4a5e, #a6d8ea)',
  impassable: 'light-dark(#5a5046, #110f0c)',
  impassableDetail: 'light-dark(#efe5cc, #9a9385)',
  zoneTrap: 'light-dark(#b3261e, #ff8a80)',
  zoneSecret: 'light-dark(#6a3fa0, #c9a7ff)',
  zoneTrigger: 'light-dark(#a55400, #ffb74d)',
  zoneArea: 'light-dark(#1f6f8b, #7fd0ea)',
  chip: 'light-dark(#fbf6e6, #1f1b17)',
  sideParty: 'light-dark(#4fae57, #73d27b)',
  sideFoe: 'light-dark(#a51d16, #b3221a)',
  sideNeutral: 'light-dark(#bcb4a4, #d2cbbd)',
  sideAmbient: 'light-dark(#7aa5d9, #a2c3ec)',
  tokenBody: 'light-dark(#2a221b, #16130f)',
  tokenText: '#f6ecd6',
  tokenEdge: 'light-dark(#1c1610, #ecdcc4)',
  shadow: 'light-dark(rgb(50 30 5 / 0.5), rgb(0 0 0 / 0.75))',
  fog: 'light-dark(#14100b, #050403)',
  fogMemory: 'light-dark(#14100b, #b4bfd6)',
  previewWall: 'light-dark(#8a6508, #e3bb52)',
  previewDoor: 'light-dark(#9a4a12, #f29a5a)',
  previewWindow: 'light-dark(#1f6f8b, #7fd0ea)',
  previewSecret: 'light-dark(#6a3fa0, #c9a7ff)',
  previewEraser: 'light-dark(#b3261e, #ff8a80)',
};

/** A colour of the canvas as CSS, for markup that shows the same thing, such as the token preview. */
export const cssColour = (name: keyof Palette): string => SOURCES[name];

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

/** Whether a resolved `rgb(…)` colour is dark: the glows are added as light on a dark ground and laid as a wash on a light one. */
export function isDark(colour: string): boolean {
  const [r = 255, g = 255, b = 255] = (colour.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
}
