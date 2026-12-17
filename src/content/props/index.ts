import { PROP_CATALOG } from '../../domain/board/propCatalog';
import { DELAPOUITE, type IconEntry, LORC } from '../icons';

/** Every file of the folder by its path, as the text of the svg. */
// Stryker disable all: Vite reads the glob's arguments as literals at build time, so a mutant of them does not parse
const FILES = import.meta.glob<string>('./*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
// Stryker restore all

/** Who drew each icon of the props, which are from game-icons.net under the same licence as the creature icons (see `ICON_LICENSE`). */
export const PROP_ICON_AUTHORS: Readonly<Record<string, IconEntry['author']>> = {
  sarcophagus: DELAPOUITE,
  coffin: LORC,
  tombstone: LORC,
  'sword-altar': DELAPOUITE,
  'stone-bust': DELAPOUITE,
  'ionic-column': DELAPOUITE,
  fountain: LORC,
  well: DELAPOUITE,
  table: DELAPOUITE,
  'wooden-chair': DELAPOUITE,
  'park-bench': DELAPOUITE,
  bed: DELAPOUITE,
  bookshelf: DELAPOUITE,
  chest: DELAPOUITE,
  barrel: DELAPOUITE,
  'wooden-crate': DELAPOUITE,
  'fire-bowl': LORC,
  campfire: LORC,
  anvil: LORC,
  'stone-throne': LORC,
  'red-carpet': DELAPOUITE,
  'stone-pile': DELAPOUITE,
  'spider-web': LORC,
  oak: LORC,
  rock: LORC,
};

/** The text of the svg of an icon, or undefined when there is none. */
export const propIconSvg = (icon: string): string | undefined => FILES[`./${icon}.svg`];

/** The outline of an icon: the path of the white drawing in its svg, in a 512 by 512 box; null when there is none. */
export function propIconPath(icon: string): string | null {
  // Stryker disable next-line OptionalChaining: equivalent, every svg of the catalogue holds the white path, so the match is never null
  return propIconSvg(icon)?.match(/<path fill="#fff" d="([^"]+)"/)?.[1] ?? null;
}

/** The icons of the catalogue as the credits page lists them: one per prop, in catalogue order. */
export function propIconEntries(): IconEntry[] {
  return PROP_CATALOG.map((prop) => ({
    label: prop.name,
    name: prop.icon,
    author: PROP_ICON_AUTHORS[prop.icon] as IconEntry['author'],
    src: `data:image/svg+xml,${encodeURIComponent(propIconSvg(prop.icon) as string)}`,
  }));
}
