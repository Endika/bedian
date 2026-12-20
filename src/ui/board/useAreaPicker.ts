import { useCallback, useState } from 'preact/hooks';
import type { View } from '../../application/board/editor/viewport';
import {
  type AreaPicking,
  type AreaPickRequest,
  type AreaPlace,
  backToOrigin,
  confirmPicking,
  coveredCells,
  needsAim,
  startPicking,
} from '../../application/board/table/areaPicking';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint } from '../../application/board/table/cellAt';
import { placingCellMessage } from '../../application/board/table/tableMessages';
import { arrowStep } from '../../application/board/table/tokenControl';
import {
  AREA_CANCELLED_MESSAGE,
  AREA_OUTSIDE_MESSAGE,
  AREA_SAME_MESSAGE,
  areaPlacedText,
  areaStartMessage,
} from '../../application/combat/areaTexts';
import type { Cell } from '../../domain/board/edges';
import type { TableControl } from './useTableControl';

type Point = { x: number; y: number };

type Inputs = {
  scene: BoardScene;
  seen: View;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

/** The area being placed, and who it is for: the form that asked for it is told where it was put. */
type Choosing = { picking: AreaPicking; label: string; done(place: AreaPlace): void };

/**
 * The game master puts the area of a saving throw on the board: a tap, or the arrow keys, set the cursor and the
 * cells it would cover are shown at once; Space or Enter choose the cell, Escape leaves the form as it was. A cone
 * or a line asks for its origin and then for its aim. Nothing is sent from here: the form keeps what was chosen.
 */
export function useAreaPicker({ scene, seen, control, focusMap }: Inputs) {
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const { map } = scene;
  const drop = useCallback(() => setChoosing(null), []);

  function begin(label: string, request: AreaPickRequest, done: (place: AreaPlace) => void) {
    const picking = startPicking(request);
    setChoosing({ picking, label, done });
    control.say(areaStartMessage(picking.stage, needsAim(picking.shape)));
    focusMap();
  }

  function cancel() {
    setChoosing(null);
    control.say(AREA_CANCELLED_MESSAGE);
    focusMap();
  }

  const inside = ({ x, y }: Cell) => x >= 0 && y >= 0 && x < map.width && y < map.height;

  function moveTo(current: Choosing, at: Cell) {
    if (!inside(at)) return control.say(AREA_OUTSIDE_MESSAGE);
    setChoosing({ ...current, picking: { ...current.picking, at } });
    // The bar says how many cells it covers.
    control.say(placingCellMessage(at));
  }

  function confirm({ picking, label, done }: Choosing) {
    const next = confirmPicking(picking);
    if (next.kind === 'same') return control.say(AREA_SAME_MESSAGE);
    if (next.kind === 'next') {
      setChoosing({ picking: next.picking, label, done });
      return control.say(areaStartMessage(next.picking.stage, true));
    }
    setChoosing(null);
    done(next.place);
    control.say(areaPlacedText(picking.shape, next.place.center, next.place.aim));
  }

  function changeOrigin(current: Choosing) {
    const picking = backToOrigin(current.picking);
    setChoosing({ ...current, picking });
    control.say(areaStartMessage(picking.stage, true));
  }

  /** The keys of the choice: arrows move the cursor, Space and Enter choose its cell and Escape leaves. */
  function onKeyDown(current: Choosing, event: KeyboardEvent): boolean {
    if (event.altKey || event.ctrlKey || event.metaKey) return false;
    const step = arrowStep(event.key);
    if (step) {
      event.preventDefault();
      moveTo(current, { x: current.picking.at.x + step.dx, y: current.picking.at.y + step.dy });
      return true;
    }
    const keys: Record<string, () => void> = {
      ' ': () => confirm(current),
      Enter: () => confirm(current),
      Escape: cancel,
    };
    const action = keys[event.key];
    if (!action) return false;
    event.preventDefault();
    action();
    return true;
  }

  return {
    begin,
    /** Whether an area is being placed, which hides the menu that asked for it. */
    picking: choosing !== null,
    /** Drops what is being placed without a word, as when the menu it came from is gone. */
    drop,
    /** The area being placed, or null while none is. */
    choosing: choosing && {
      label: choosing.label,
      stage: choosing.picking.stage,
      aimed: needsAim(choosing.picking.shape),
      at: choosing.picking.at,
      origin: choosing.picking.origin,
      cells: coveredCells(choosing.picking, map),
      confirm: () => confirm(choosing),
      changeOrigin: () => changeOrigin(choosing),
      cancel,
      onKeyDown: (event: KeyboardEvent) => onKeyDown(choosing, event),
      tap: (point: Point) => moveTo(choosing, cellOfPoint(point, seen.cellPx)),
    },
  };
}
