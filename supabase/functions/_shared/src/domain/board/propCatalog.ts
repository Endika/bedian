// Generated from src/domain/board/propCatalog.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Where a prop belongs, so that a map of a crypt is not furnished with a tavern's tables. */
export const PROP_TAGS = [
  'crypt',
  'temple',
  'tavern',
  'house',
  'forest',
  'cave',
  'dungeon',
  'castle',
] as const;
export type PropTag = (typeof PROP_TAGS)[number];

/** How much a prop covers whoever stands behind it, as the SRD sets it: none, half (+2) or three quarters (+5). */
export const COVERS = ['none', 'half', 'three_quarters'] as const;
export type Cover = (typeof COVERS)[number];

export const MIN_PROP_SIDE = 1;
export const MAX_PROP_SIDE = 3;

export type PropDefinition = {
  /** Stable, in English: maps keep it for good. */
  id: string;
  /** In Spanish, as the table reads it. */
  name: string;
  /** The name of its drawing, the file in `content/props`. */
  icon: string;
  /** Cells wide and tall before any rotation. */
  width: number;
  height: number;
  /** Nobody stands on or crosses its cells. */
  blocksMove: boolean;
  /** Its cells are opaque, as a wall is; only for props that also block movement and are at most two cells a side. */
  blocksSight: boolean;
  cover: Cover;
  tags: readonly PropTag[];
  /** Painted on the ground, under everything else, as a rug is. */
  flat?: boolean;
};

export const PROP_CATALOG: readonly PropDefinition[] = [
  {
    id: 'sarcophagus',
    name: 'Sarcófago',
    icon: 'sarcophagus',
    width: 1,
    height: 2,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['crypt', 'temple', 'dungeon'],
  },
  {
    id: 'coffin',
    name: 'Ataúd',
    icon: 'coffin',
    width: 1,
    height: 2,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['crypt', 'house'],
  },
  {
    id: 'gravestone',
    name: 'Lápida',
    icon: 'tombstone',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['crypt', 'forest'],
  },
  {
    id: 'altar',
    name: 'Altar',
    icon: 'sword-altar',
    width: 2,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['temple', 'crypt', 'dungeon'],
  },
  {
    id: 'statue',
    name: 'Estatua',
    icon: 'stone-bust',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: true,
    cover: 'three_quarters',
    tags: ['temple', 'crypt', 'castle', 'dungeon'],
  },
  {
    id: 'column',
    name: 'Columna',
    icon: 'ionic-column',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: true,
    cover: 'three_quarters',
    tags: ['temple', 'crypt', 'castle', 'dungeon'],
  },
  {
    id: 'fountain',
    name: 'Fuente',
    icon: 'fountain',
    width: 2,
    height: 2,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['temple', 'castle', 'forest'],
  },
  {
    id: 'well',
    name: 'Pozo',
    icon: 'well',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['forest', 'house', 'castle'],
  },
  {
    id: 'table',
    name: 'Mesa',
    icon: 'table',
    width: 2,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['tavern', 'house', 'castle', 'dungeon'],
  },
  {
    id: 'chair',
    name: 'Silla',
    icon: 'wooden-chair',
    width: 1,
    height: 1,
    blocksMove: false,
    blocksSight: false,
    cover: 'none',
    tags: ['tavern', 'house', 'castle'],
  },
  {
    id: 'bench',
    name: 'Banco',
    icon: 'park-bench',
    width: 2,
    height: 1,
    blocksMove: false,
    blocksSight: false,
    cover: 'none',
    tags: ['tavern', 'temple', 'forest'],
  },
  {
    id: 'bed',
    name: 'Cama',
    icon: 'bed',
    width: 1,
    height: 2,
    blocksMove: false,
    blocksSight: false,
    cover: 'half',
    tags: ['house', 'tavern', 'castle'],
  },
  {
    id: 'bookshelf',
    name: 'Estantería',
    icon: 'bookshelf',
    width: 2,
    height: 1,
    blocksMove: true,
    blocksSight: true,
    cover: 'three_quarters',
    tags: ['house', 'castle', 'temple'],
  },
  {
    id: 'chest',
    name: 'Cofre',
    icon: 'chest',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['dungeon', 'crypt', 'house', 'castle', 'cave'],
  },
  {
    id: 'barrel',
    name: 'Barril',
    icon: 'barrel',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['tavern', 'dungeon', 'house', 'castle'],
  },
  {
    id: 'crate',
    name: 'Caja',
    icon: 'wooden-crate',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['tavern', 'dungeon', 'house', 'cave'],
  },
  {
    id: 'brazier',
    name: 'Brasero',
    icon: 'fire-bowl',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['temple', 'crypt', 'castle', 'dungeon'],
  },
  {
    id: 'bonfire',
    name: 'Hoguera',
    icon: 'campfire',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'none',
    tags: ['forest', 'cave'],
  },
  {
    id: 'anvil',
    name: 'Yunque',
    icon: 'anvil',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['house', 'castle'],
  },
  {
    id: 'throne',
    name: 'Trono',
    icon: 'stone-throne',
    width: 1,
    height: 1,
    blocksMove: true,
    blocksSight: false,
    cover: 'half',
    tags: ['castle', 'temple', 'dungeon'],
  },
  {
    id: 'rug',
    name: 'Alfombra',
    icon: 'red-carpet',
    width: 2,
    height: 3,
    blocksMove: false,
    blocksSight: false,
    cover: 'none',
    tags: ['house', 'castle', 'tavern', 'temple'],
    flat: true,
  },
  {
    id: 'rubble',
    name: 'Escombros',
    icon: 'stone-pile',
    width: 1,
    height: 1,
    blocksMove: false,
    blocksSight: false,
    cover: 'half',
    tags: ['crypt', 'cave', 'dungeon', 'castle'],
  },
  {
    id: 'cobweb',
    name: 'Telaraña',
    icon: 'spider-web',
    width: 1,
    height: 1,
    blocksMove: false,
    blocksSight: false,
    cover: 'none',
    tags: ['crypt', 'cave', 'dungeon', 'house'],
  },
  {
    id: 'tree',
    name: 'Árbol',
    icon: 'oak',
    width: 2,
    height: 2,
    blocksMove: true,
    blocksSight: true,
    cover: 'three_quarters',
    tags: ['forest'],
  },
  {
    id: 'boulder',
    name: 'Roca grande',
    icon: 'rock',
    width: 2,
    height: 2,
    blocksMove: true,
    blocksSight: true,
    cover: 'three_quarters',
    tags: ['forest', 'cave'],
  },
];

/** The prop of a catalogue id, or undefined when there is none. */
export function propById(id: string): PropDefinition | undefined {
  return PROP_CATALOG.find((prop) => prop.id === id);
}
