import type { Cell } from '../../../domain/board/edges';
import type { ClueSense, ZoneKind } from '../../../domain/board/GridMap';
import type { SecretsAnswer } from '../BoardGateway';
import { anchorOf, zoneCells } from './zoneCells';

export type FoundKind = ZoneKind | 'stir';

export type FoundMark = {
  id: string;
  kind: FoundKind;
  cells: readonly Cell[];
  anchor: Cell;
  sense: ClueSense | null;
};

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
