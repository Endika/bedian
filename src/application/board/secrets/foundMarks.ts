import type { Cell } from '../../../domain/board/edges';
import type { ZoneKind } from '../../../domain/board/GridMap';
import type { SecretsAnswer } from '../BoardGateway';
import { anchorOf, zoneCells } from './zoneCells';

/** A zone the tokens found, as the board marks it: its cells, and the one that carries the sign. */
export type FoundMark = { id: string; kind: ZoneKind; cells: readonly Cell[]; anchor: Cell };

/** What to mark on the board of what was found; the other view is the game master's, which marks nothing until a zone is chosen. */
export const foundMarks = (answer: SecretsAnswer | null, width: number): FoundMark[] =>
  answer === null || answer.view !== 'found'
    ? []
    : answer.zones.map(({ id, kind, cells }) => ({
        id,
        kind,
        cells: zoneCells(cells, width),
        anchor: anchorOf(cells, width),
      }));
