import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import { boardErrorMessage } from '../../application/board/boardMessages';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { Size, View } from '../../application/board/editor/viewport';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint } from '../../application/board/table/cellAt';
import { holdsForMenu } from '../../application/board/table/hold';
import { pendingCast } from '../../application/board/table/pieces';
import { type PlacingAction, placingKey } from '../../application/board/table/placement';
import { sendAmbient, sendUndo } from '../../application/board/table/tableActions';
import { tokenAt } from '../../application/board/table/tokenControl';
import { showCommand } from '../../application/board/table/tokenMenu';
import { type LastMove, planUndo } from '../../application/board/table/undo';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { Seat } from '../../application/campaign/CampaignSeats';
import type { CombatView } from '../../application/combat/CombatGateway';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { TurnActs } from '../combat/useCombat';
import type { PieceHandlers } from '../maps/MapCanvas';
import { useServices } from '../services/ServicesProvider';
import { useAreaPicker } from './useAreaPicker';
import { useEdgeEditor } from './useEdgeEditor';
import { useFogBrush } from './useFogBrush';
import { useGroupTools } from './useGroupTools';
import { useHold } from './useHold';
import { cellOfEvent, type Origin, usePlacing } from './usePlacing';
import { useRouteMarker } from './useRouteMarker';
import type { TableControl } from './useTableControl';
import { useTokenMenu } from './useTokenMenu';

type Inputs = {
  board: BoardSummary;
  campaignId: string;
  /** What distances are shown in. */
  unit: DistanceUnit;
  /** The combat of the table: the creature in turn has more in its menu. */
  combat: CombatView | null;
  /** What the menu asks of the combat; none when the table has no combat to act in. */
  turnActs: TurnActs | null;
  view: ViewAnswer;
  scene: BoardScene;
  role: CampaignRole | null;
  userId: string;
  seats: readonly Seat[];
  seen: View;
  screen: Size;
  control: TableControl;
  /** Whether the view is of the whole board, as only the game master may have it: walls are edited from there only. */
  whole: boolean;
  /** The last move of the game master that may still be undone, if any. */
  lastMove: LastMove | null;
  /** The move is let go, whether it was undone or not: it is undone once. */
  forgetMove(): void;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
  /** The person asked for the sheet of a token. */
  onSheet(token: BoardToken): void;
};

/** What is in hand, waiting for the cell where it is to land. */
type Landing = {
  move(action: Exclude<PlacingAction, { type: 'start' | 'cancel' }>): void;
  confirm(): void;
  cancel(): void;
};

export type GmTools = ReturnType<typeof useGmTools>;

/** What the game master does on the board, one tool at a time; a player has only the menu of a token. */
export function useGmTools({
  board,
  campaignId,
  unit,
  combat,
  turnActs,
  view,
  scene,
  role,
  userId,
  seats,
  seen,
  screen,
  control,
  whole,
  lastMove,
  forgetMove,
  focusMap,
  onSheet,
}: Inputs) {
  const { board: gateway, movement } = useServices();
  const isGm = role === 'gm';
  const { map } = scene;
  const work = { board, view, scene, isGm, seen, screen, control, focusMap };
  const group = useGroupTools({ ...work, campaignId });
  const fog = useFogBrush(work);
  const edges = useEdgeEditor({ ...work, whole });
  const route = useRouteMarker({ board, scene, isGm, seen, control, focusMap });
  const area = useAreaPicker({ scene, seen, control, focusMap });
  const placing = usePlacing({ boardId: board.id, view, map, seen, screen, control, focusMap });
  const menu = useTokenMenu({
    boardId: board.id,
    view,
    map,
    unit,
    combat,
    turnActs,
    seats,
    userId,
    isGm,
    control,
    route,
    area,
    focusMap,
    onSheet,
  });
  const hold = useHold();

  const pasting: Landing = {
    move: group.movePasting,
    confirm: group.confirmPasting,
    cancel: group.cancelPasting,
  };
  const landing = placing.piece ? placing : group.pasting ? pasting : null;
  const strokes = [fog.pointer, edges.pointer, group.pointer];
  const strokeUnderWay = () => strokes.find((stroke) => stroke.busy());

  const tokenAtCell = (cell: Cell): BoardToken | null => {
    const under = tokenAt(map.tokens, cell);
    return (under && view.tokens.find((token) => token.id === under.id)) ?? null;
  };

  /** Ctrl and C, X or V copy, cut and paste the tokens chosen. */
  function onClipboardKey(event: KeyboardEvent): boolean {
    const action = { c: group.copy, x: group.cut, v: group.startPasting }[
      event.key.toLowerCase() as 'c' | 'x' | 'v'
    ];
    if (!action) return false;
    event.preventDefault();
    action();
    return true;
  }

  function onLandingKey(event: KeyboardEvent, inHand: Landing): boolean {
    const key = placingKey(event.key);
    if (!key) return false;
    event.preventDefault();
    if (key.type === 'confirm') inHand.confirm();
    else if (key.type === 'cancel') inHand.cancel();
    else inHand.move({ type: 'step', step: key.step, map });
    return true;
  }

  /** S chooses the token under the cursor or lets it go, and Escape lets go of them all. */
  function onChoosingKey(event: KeyboardEvent): boolean {
    if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      group.toggleChosen();
      return true;
    }
    if (event.key !== 'Escape' || control.selected || group.chosenCount === 0) return false;
    event.preventDefault();
    group.clearChosen();
    return true;
  }

  function onMenuKey(event: KeyboardEvent): boolean {
    if (event.key.toLowerCase() !== 'm' || !control.selected) return false;
    event.preventDefault();
    menu.openOn(control.selected);
    return true;
  }

  function onKeyDown(event: KeyboardEvent): boolean {
    if (event.altKey) return false;
    const command = event.ctrlKey || event.metaKey;
    if (!isGm) return !command && onMenuKey(event);
    if (route.marking?.onKeyDown(event) || area.choosing?.onKeyDown(event)) return true;
    if (command) return onClipboardKey(event);
    if (landing) return onLandingKey(event, landing);
    return (
      fog.onKeyDown(event) || edges.onKeyDown(event) || onChoosingKey(event) || onMenuKey(event)
    );
  }

  /** The handlers of the map: a touch chooses the cell of a piece being placed, and a hold of a finger on a token opens its menu. */
  const pieces: PieceHandlers = {
    grab(point, pointerType, shift) {
      hold.stop();
      // While tokens are being pasted a touch picks the cell, even one with a token on it.
      if (group.pasting || route.marking || area.choosing) return false;
      if (!placing.piece) {
        if (fog.on) return fog.pointer.grab(point);
        if (edges.on) return edges.pointer.grab(point);
        if (group.takes(shift)) return group.pointer.grab(point);
      }
      const taken = control.pieces.grab(point, pointerType, shift);
      if (taken && holdsForMenu(pointerType)) {
        hold.start(point, () => {
          control.pieces.cancel();
          menu.openOn(tokenAtCell(cellOfPoint(point, seen.cellPx)) as BoardToken);
        });
      }
      return taken;
    },
    drag(point) {
      const stroke = strokeUnderWay();
      if (stroke) return stroke.drag(point);
      hold.moved(point);
      control.pieces.drag(point);
    },
    drop(point) {
      hold.stop();
      return (strokeUnderWay() ?? control.pieces).drop(point);
    },
    cancel() {
      hold.stop();
      for (const stroke of strokes) stroke.cancel();
      control.pieces.cancel();
    },
    tap(point: Point) {
      const marking = route.marking ?? area.choosing;
      if (marking) return marking.tap(point);
      const inHand = group.pasting ? pasting : landing;
      if (!inHand) return control.pieces.tap(point);
      inHand.move({ type: 'pick', cell: cellOfPoint(point, seen.cellPx), map });
    },
  };

  return {
    isGm,
    pending: isGm ? pendingCast(seats, view.tokens) : [],
    placing,
    group,
    fog,
    edges,
    route,
    area,
    /** Whether the arrows work a tool instead of moving the plan. */
    takesArrows:
      landing !== null || fog.on || edges.on || route.marking !== null || area.choosing !== null,
    pieces,
    onKeyDown,
    menu: {
      open: menu.open,
      back: menu.back,
      dismiss: menu.dismiss,
      /** A right click on a token opens its menu, which holds its sheet for anyone and what the game master does for the game master; anywhere else the browser keeps its own. */
      onContextMenu(event: MouseEvent, origin: Origin) {
        const token = tokenAtCell(cellOfEvent(event, origin, seen));
        if (!token) return;
        event.preventDefault();
        menu.openOn(token);
      },
    },
    ambient: {
      still: combat !== null,
      /** Sets the townsfolk walking, once for each press; in a combat it says why they do not. */
      async walk() {
        if (combat !== null) control.say(boardErrorMessage('in_combat'));
        else await control.act(null, () => sendAmbient(gateway, board.id, view.version));
      },
    },
    /** Sends the last move of the game master back, once. */
    async undo() {
      if (!lastMove || control.busy()) return;
      const plan = planUndo(view, lastMove, movement);
      forgetMove();
      if (plan.ok) await control.act(null, () => sendUndo(gateway, board.id, plan));
      else control.say(plan.message);
    },
    /** Shows a token to the players, as the entry of its menu does; one that is not there any more is left alone. */
    show(tokenId: string) {
      const token = view.tokens.find(({ id }) => id === tokenId);
      if (token) menu.run(token, showCommand(token));
    },
  };
}
