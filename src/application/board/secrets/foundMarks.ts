import type { Cell } from '../../../domain/board/edges';
import type { ClueSense, ZoneKind } from '../../../domain/board/GridMap';
import type { SecretsAnswer } from '../BoardGateway';
import { anchorOf, zoneCells } from './zoneCells';

/** What a mark is of: a zone of the map, or a creature that hides and stirs. */
export type FoundKind = ZoneKind | 'stir';

/** A zone the tokens found, or a creature they noticed stirring, as the board marks it: its cells, the one that carries the sign, and the sense of its clue if it has one. */
export type FoundMark = {
  id: string;
  kind: FoundKind;
  cells: readonly Cell[];
  anchor: Cell;
  sense: ClueSense | null;
};

/** What to mark on the board of what was found; the other view is the game master's, which marks nothing until a zone is chosen. */
export const foundMarks = (answer: SecretsAnswer | null, width: number): FoundMark[] =>
  answer === null || answer.view !== 'found'
    ? []
    : [
        ...answer.zones.map(
          ({ id, kind, cells, clue }): FoundMark => ({
            id,
            kind,
            cells: zoneCells(cells, width),
            anchor: anchorOf(cells, width),
            sense: clue?.sense ?? null,
          }),
        ),
        ...(answer.stirs ?? []).map(
          ({ id, cells }): FoundMark => ({
            id,
            kind: 'stir',
            cells: zoneCells(cells, width),
            anchor: anchorOf(cells, width),
            sense: null,
          }),
        ),
      ];
