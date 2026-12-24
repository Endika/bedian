import type { Cell } from '../../../domain/board/edges';
import type { GridMap, PlacedProp } from '../../../domain/board/GridMap';
import {
  type Cover,
  PROP_CATALOG,
  type PropDefinition,
  type PropTag,
} from '../../../domain/board/propCatalog';
import { type Box, propBox, propPlacementProblem } from '../../../domain/board/props';
import { matchesTokens, normalizeText, searchTokens } from '../../compendium/normalize';
import { andList } from '../../shared/lists';

export const PROP_TAG_LABELS: Readonly<Record<PropTag, string>> = {
  crypt: 'Cripta',
  temple: 'Templo',
  tavern: 'Taberna',
  house: 'Casa',
  forest: 'Bosque',
  cave: 'Cueva',
  dungeon: 'Mazmorra',
  castle: 'Castillo',
};

/** The props of the catalogue that carry the tag (every one when it is null) and whose name holds the words typed, whatever the accents or the case. */
export function propsMatching(tag: PropTag | null, query: string): PropDefinition[] {
  const tokens = searchTokens(query);
  return PROP_CATALOG.filter(
    (prop) =>
      (tag === null || prop.tags.includes(tag)) && matchesTokens(normalizeText(prop.name), tokens),
  );
}

/** «1×2 casillas», or «1 casilla» for a single one. */
export const propSizeText = ({
  width,
  height,
}: Pick<PropDefinition, 'width' | 'height'>): string =>
  width * height === 1 ? '1 casilla' : `${width}×${height} casillas`;

export const COVER_LABELS: Readonly<Record<Cover, string>> = {
  none: 'Sin cobertura',
  half: 'Cobertura media (+2)',
  three_quarters: 'Cobertura de tres cuartos (+5)',
};

/** What a prop does at the table, in a line: cover, and whether it stops steps and sight. */
export function propRulesText({
  cover,
  blocksMove,
  blocksSight,
}: Pick<PropDefinition, 'cover' | 'blocksMove' | 'blocksSight'>): string {
  const stops = [blocksMove ? 'el paso' : null, blocksSight ? 'la vista' : null].filter(
    (what) => what !== null,
  );
  return stops.length === 0
    ? `${COVER_LABELS[cover]}; no bloquea nada.`
    : `${COVER_LABELS[cover]}; bloquea ${andList(stops)}.`;
}

/** The prop in hand: a catalogue id and the turn it lies at. */
export type HeldProp = { propId: string; rotation: PlacedProp['rotation'] };

/** The cells a prop in hand would take with its top left cell on `cell`, and whether it fits; null when its id is unknown. */
export function ghostOf(
  map: GridMap,
  held: HeldProp,
  cell: Cell,
): { box: Box; fits: boolean } | null {
  const prop = { ...held, x: cell.x, y: cell.y };
  const box = propBox(prop);
  return box && { box, fits: propPlacementProblem(map, prop) === null };
}
