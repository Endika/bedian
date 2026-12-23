import { useRef, useState } from 'preact/hooks';
import type { ViewAnswer } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import type { Size, View } from '../../application/board/editor/viewport';
import { cellUnder } from '../../application/board/table/cellAt';
import { dropOn, type NewPiece } from '../../application/board/table/pieces';
import { type Placing, placingReducer } from '../../application/board/table/placement';
import { sendPlace } from '../../application/board/table/tableActions';
import {
  PLACING_CANCELLED_MESSAGE,
  placingCellMessage,
  placingMessage,
} from '../../application/board/table/tableMessages';
import type { Cell } from '../../domain/board/edges';
import type { GridMap } from '../../domain/board/GridMap';
import { useServices } from '../services/ServicesProvider';
import type { TableControl } from './useTableControl';

type Inputs = {
  boardId: string;
  view: ViewAnswer;
  map: GridMap;
  seen: View;
  screen: Size;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

/** Where the stage is on the page. */
export type Origin = { left: number; top: number };

export const cellOfEvent = (event: MouseEvent, origin: Origin, seen: View): Cell =>
  cellUnder(seen, { x: origin.left, y: origin.top }, { x: event.clientX, y: event.clientY });

/** Puts a new piece on the board: with the cursor and the keys, or dropped from the panel. */
export function usePlacing({ boardId, view, map, seen, screen, control, focusMap }: Inputs) {
  const { board: gateway } = useServices();
  const [piece, setPiece] = useState<Placing | null>(null);
  const [preview, setPreview] = useState<Placing | null>(null);
  const dragged = useRef<NewPiece | null>(null);

  const place = (placed: NewPiece, at: Cell) =>
    control.act(null, () => sendPlace(gateway, boardId, view.version, placed, at));

  function put(next: Placing | null, say: string) {
    setPiece(next);
    control.say(say);
  }

  return {
    /** The piece in hand and the cell it would go to. */
    piece,
    /** The piece being dragged from the panel, where it would land. */
    preview,
    begin(taken: NewPiece) {
      const start = { type: 'start', piece: taken, view: seen, screen, map } as const;
      put(placingReducer(null, start), placingMessage(taken.label));
      focusMap();
    },
    /** Places the piece where it is; it stays in hand when the server refuses. */
    async confirm() {
      if (!piece || control.busy()) return;
      const outcome = await place(piece.piece, piece.cell);
      if (outcome.reload) setPiece(null);
    },
    cancel: () => put(null, PLACING_CANCELLED_MESSAGE),
    move(action: Parameters<typeof placingReducer>[1]) {
      const next = placingReducer(piece, action) as Placing;
      put(next, placingCellMessage(next.cell));
    },
    dragging: {
      start(taken: NewPiece) {
        dragged.current = taken;
      },
      end() {
        dragged.current = null;
        setPreview(null);
      },
      /** Shows on the map where the piece would land, and nothing where it would not. */
      over(event: DragEvent, origin: Origin) {
        const taken = dragged.current;
        if (!taken) return;
        event.preventDefault();
        const cell = dropOn(cellOfEvent(event, origin, seen), taken, map);
        setPreview((shown) => {
          if (shown?.cell.x === cell?.x && shown?.cell.y === cell?.y) return shown;
          return cell && { piece: taken, cell };
        });
      },
      drop(event: DragEvent, origin: Origin) {
        const taken = dragged.current;
        if (!taken) return;
        event.preventDefault();
        dragged.current = null;
        setPreview(null);
        const at = dropOn(cellOfEvent(event, origin, seen), taken, map);
        if (at) place(taken, at);
        else control.say(boardFailureMessage({ ok: false, error: 'out_of_bounds' }));
      },
    },
  };
}
