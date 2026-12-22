import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import { boardErrorMessage, boardFailureMessage } from '../../application/board/boardMessages';
import type { Size, View } from '../../application/board/editor/viewport';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint, cellUnder } from '../../application/board/table/cellAt';
import { HOLD_MS, holdsForMenu, movedBeyondSlop } from '../../application/board/table/hold';
import { type MenuAction, menuReducer } from '../../application/board/table/menuState';
import { dropOn, type NewPiece, pendingCast } from '../../application/board/table/pieces';
import { type Placing, placingKey, placingReducer } from '../../application/board/table/placement';
import { withRouteEntry } from '../../application/board/table/routeMarking';
import {
  sendAmbient,
  sendChange,
  sendPlace,
  sendUndo,
} from '../../application/board/table/tableActions';
import {
  PLACING_CANCELLED_MESSAGE,
  placingCellMessage,
  placingMessage,
} from '../../application/board/table/tableMessages';
import {
  type BarForm,
  type BarStep,
  type BarsOutcome,
  barAmountCommand,
  barAmountFormOf,
  barEditCommand,
  barFormOf,
  type TypedBar,
} from '../../application/board/table/tokenBarsMenu';
import {
  type BorderCommand,
  type BorderForm,
  borderCommand,
  borderFormOf,
} from '../../application/board/table/tokenBorderMenu';
import {
  type ConditionsForm,
  conditionsCommand,
  conditionsFormOf,
  type TypedConditions,
} from '../../application/board/table/tokenConditionsMenu';
import { tokenAt } from '../../application/board/table/tokenControl';
import {
  type AmountForm,
  asksHp,
  type HpOutcome,
  hpCommand,
  hpFormOf,
} from '../../application/board/table/tokenHp';
import {
  ATTACK_WITH_STEP,
  type CoverStep,
  coverCommand,
  type DisguiseCommand,
  entriesOf,
  type MenuEntry,
  type MenuStep,
  type PatchCommand,
  renameCommand,
  SAVE_WITH_STEP,
  type ServerCommand,
  seatPeople,
  showCommand,
  type TypedCover,
} from '../../application/board/table/tokenMenu';
import { type LastMove, planUndo } from '../../application/board/table/undo';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { Seat } from '../../application/campaign/CampaignSeats';
import type { CombatView } from '../../application/combat/CombatGateway';
import { inTurnIds } from '../../application/combat/turnOfCombat';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { ActsRequest } from '../combat/ActsPanel';
import type { TurnActs } from '../combat/useCombat';
import type { PieceHandlers } from '../maps/MapCanvas';
import { useServices } from '../services/ServicesProvider';
import { useAreaPicker } from './useAreaPicker';
import { useEdgeEditor } from './useEdgeEditor';
import { useFogBrush } from './useFogBrush';
import { useGroupTools } from './useGroupTools';
import { useRouteMarker } from './useRouteMarker';
import type { TableControl } from './useTableControl';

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

type OpenMenu = {
  token: BoardToken;
  step: MenuStep;
  entries: MenuEntry[];
  choose(entry: MenuEntry): void;
  rename(typed: string): void;
  /** Puts on the token the disguise typed, at the step that asks for it. */
  disguise(typed: TypedCover): void;
  /** What the hit points step or the step of spending from a bar asks, or null at any other step. */
  amountForm: AmountForm | null;
  amount(typed: { amount: string; max: string }): void;
  /** The bar the step of writing a bar asks for, or null at any other step. */
  barForm: BarForm | null;
  bar(typed: TypedBar): void;
  /** The colour of the border the step asks, or null at any other step. */
  borderForm: BorderForm | null;
  /** Sets the colour chosen, or null for the one of the side. */
  border(color: string | null): void;
  /** What the step of the conditions asks, or null at any other step. */
  conditionsForm: ConditionsForm | null;
  conditions(typed: TypedConditions): void;
  /** What the steps of attacking and of the saving throw ask, or null at any other step. */
  acts: ActsRequest | null;
};

type Point = { x: number; y: number };
type Origin = { left: number; top: number };

/** What the game master has besides what a player has: the pieces to put on the board, and the menu of a token. */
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
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [preview, setPreview] = useState<Placing | null>(null);
  const [menu, steer] = useReducer(menuReducer, null);
  const [formError, setFormError] = useState<string | null>(null);
  const dragged = useRef<NewPiece | null>(null);
  const holding = useRef<{ timer: ReturnType<typeof setTimeout>; from: Point } | null>(null);
  const isGm = role === 'gm';
  const map = scene.map;
  const pending = isGm ? pendingCast(seats, view.tokens) : [];
  const group = useGroupTools({
    board,
    campaignId,
    view,
    scene,
    isGm,
    seen,
    screen,
    control,
    focusMap,
  });

  const fog = useFogBrush({ board, view, scene, isGm, seen, screen, control, focusMap });
  const edges = useEdgeEditor({ board, view, scene, isGm, whole, seen, screen, control, focusMap });
  const route = useRouteMarker({ board, scene, isGm, seen, control, focusMap });
  const area = useAreaPicker({ scene, seen, control, focusMap });

  const tokenAtCell = (cell: Point): BoardToken | null => {
    const under = tokenAt(map.tokens, cell);
    return (under && view.tokens.find((token) => token.id === under.id)) ?? null;
  };

  function place(piece: NewPiece, at: Point) {
    return control.act(null, () => sendPlace(gateway, board.id, view.version, piece, at));
  }

  function setPlacingTo(next: Placing | null, say: string) {
    setPlacing(next);
    control.say(say);
  }

  function beginPlacing(piece: NewPiece) {
    const next = placingReducer(null, { type: 'start', piece, view: seen, screen, map });
    setPlacingTo(next, placingMessage(piece.label));
    focusMap();
  }

  /** Places the piece being placed where it is; it stays in hand when the server refuses. */
  async function confirmPlacing() {
    if (!placing || control.busy()) return;
    const outcome = await place(placing.piece, placing.cell);
    if (outcome.reload) setPlacing(null);
  }

  function cancelPlacing() {
    setPlacingTo(null, PLACING_CANCELLED_MESSAGE);
  }

  function movePlacing(action: Parameters<typeof placingReducer>[1]) {
    const next = placingReducer(placing, action) as Placing;
    setPlacingTo(next, placingCellMessage(next.cell));
  }

  function openMenu(token: BoardToken) {
    if (isGm) control.select(token.id);
    setFormError(null);
    steer({ type: 'open', tokenId: token.id });
  }

  /** Leaves the menu and gives the keys back to the map. */
  function dismiss() {
    steer({ type: 'close' });
    focusMap();
  }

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

  function onKeyDown(event: KeyboardEvent): boolean {
    if (
      !isGm &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.key.toLowerCase() === 'm'
    ) {
      if (!control.selected) return false;
      event.preventDefault();
      openMenu(control.selected);
      return true;
    }
    if (!isGm || event.altKey) return false;
    if (route.marking?.onKeyDown(event) || area.choosing?.onKeyDown(event)) return true;
    if (event.ctrlKey || event.metaKey) return onClipboardKey(event);
    if (!placing && !group.pasting && (fog.onKeyDown(event) || edges.onKeyDown(event))) return true;
    if (!placing && !group.pasting) {
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        group.toggleChosen();
        return true;
      }
      if (event.key === 'Escape' && !control.selected && group.chosenCount > 0) {
        event.preventDefault();
        group.clearChosen();
        return true;
      }
      if (key !== 'm' || !control.selected) return false;
      event.preventDefault();
      openMenu(control.selected);
      return true;
    }
    const key = placingKey(event.key);
    if (!key) return false;
    event.preventDefault();
    if (key.type === 'confirm') placing ? confirmPlacing() : group.confirmPasting();
    else if (key.type === 'cancel') placing ? cancelPlacing() : group.cancelPasting();
    else if (placing) movePlacing({ type: 'step', step: key.step, map });
    else group.movePasting({ type: 'step', step: key.step, map });
    return true;
  }

  function run(token: BoardToken, command: ServerCommand) {
    dismiss();
    return control.act(null, () => sendChange(gateway, board.id, view.version, token.id, command));
  }

  /** Sends what a form came to, or says what is wrong with it and asks again, or leaves the menu when it changes nothing. */
  function finish(
    token: BoardToken,
    outcome: HpOutcome | BarsOutcome | BorderCommand | PatchCommand | DisguiseCommand | null,
  ) {
    if (outcome === null) dismiss();
    else if (outcome.kind === 'invalid') setFormError(outcome.message);
    else run(token, outcome);
  }

  function openMenuOf(token: BoardToken, step: MenuStep): OpenMenu {
    return {
      token,
      step,
      entries: withRouteEntry(
        entriesOf(
          step,
          token,
          seatPeople(seats),
          view.tokens,
          isGm,
          userId,
          turnActs !== null && inTurnIds(combat).includes(token.id),
        ),
        token,
        route.patrols,
      ),
      acts:
        step === ATTACK_WITH_STEP || step === SAVE_WITH_STEP
          ? {
              kind: step === ATTACK_WITH_STEP ? 'attack' : 'save',
              token,
              tokens: view.tokens,
              unit,
              map: scene.map,
              area: { picking: area.picking, begin: area.begin },
              error: (turnActs as TurnActs).error,
              async run(act, describe) {
                const done = await (turnActs as TurnActs).act(token.id, act);
                if (done === null) return;
                dismiss();
                control.say(describe(done));
              },
              onCancel: () => back(),
            }
          : null,
      choose(entry) {
        if (control.busy()) return;
        if (entry.command.kind === 'step') {
          setFormError(null);
          steer({ type: 'go', step: entry.command.step });
        } else if (entry.command.kind === 'route') {
          dismiss();
          route.begin(token);
        } else if (entry.command.kind === 'sheet') {
          dismiss();
          onSheet(token);
        } else if (entry.command.kind === 'endTurn') {
          dismiss();
          (turnActs as TurnActs).endTurn();
        } else run(token, entry.command);
      },
      amountForm: hpFormOf(token, step, formError) ?? barAmountFormOf(token, step, formError),
      amount(typed) {
        if (control.busy()) return;
        finish(
          token,
          asksHp(step)
            ? hpCommand(token, step.hp, typed)
            : barAmountCommand(token, step as BarStep, typed),
        );
      },
      borderForm: borderFormOf(token, step),
      border(color) {
        if (control.busy()) return;
        finish(token, borderCommand(token, color));
      },
      conditionsForm: conditionsFormOf(token, step),
      conditions(typed) {
        if (control.busy()) return;
        finish(token, conditionsCommand(token, typed));
      },
      barForm: barFormOf(token, step, formError),
      bar(typed) {
        if (control.busy()) return;
        finish(token, barEditCommand(token, step as BarStep, typed));
      },
      rename(typed) {
        if (control.busy()) return;
        finish(token, renameCommand(token, typed));
      },
      disguise(typed) {
        if (control.busy()) return;
        finish(token, coverCommand(token, (step as CoverStep).cover, typed));
      },
    };
  }

  const openToken = menu ? (view.tokens.find((token) => token.id === menu.tokenId) ?? null) : null;
  const open = menu && openToken ? openMenuOf(openToken, menu.step) : null;
  const menuGone = open === null;
  const dropArea = area.drop;
  useEffect(() => {
    if (menuGone) dropArea();
  }, [menuGone, dropArea]);

  /** Escape: back to the first step, or out of the menu from there. */
  const back = () => {
    if (area.picking) return;
    const action: MenuAction = { type: 'back' };
    steer(action);
    if (menuReducer(menu, action) === null) focusMap();
  };

  function stopHold() {
    if (holding.current) clearTimeout(holding.current.timer);
    holding.current = null;
  }
  useEffect(() => stopHold, []);

  /** The handlers of the map: a touch chooses the cell of a piece being placed, and a hold of a finger on a token opens its menu. */
  const pieces: PieceHandlers = {
    grab(point, pointerType, shift) {
      stopHold();
      // While tokens are being pasted a touch picks the cell, even one with a token on it.
      if (group.pasting) return false;
      if (route.marking || area.choosing) return false;
      if (!placing && fog.on) return fog.pointer.grab(point);
      if (!placing && edges.on) return edges.pointer.grab(point);
      if (!placing && group.takes(shift)) return group.pointer.grab(point);
      const taken = control.pieces.grab(point, pointerType, shift);
      if (taken && holdsForMenu(pointerType)) {
        holding.current = {
          from: point,
          timer: setTimeout(() => {
            holding.current = null;
            control.pieces.cancel();
            openMenu(tokenAtCell(cellOfPoint(point, seen.cellPx)) as BoardToken);
          }, HOLD_MS),
        };
      }
      return taken;
    },
    drag(point) {
      if (fog.pointer.busy()) return fog.pointer.drag(point);
      if (edges.pointer.busy()) return edges.pointer.drag(point);
      if (group.pointer.busy()) return group.pointer.drag(point);
      if (holding.current && movedBeyondSlop(holding.current.from, point)) stopHold();
      control.pieces.drag(point);
    },
    drop(point) {
      stopHold();
      if (fog.pointer.busy()) return fog.pointer.drop(point);
      if (edges.pointer.busy()) return edges.pointer.drop(point);
      if (group.pointer.busy()) return group.pointer.drop(point);
      return control.pieces.drop(point);
    },
    cancel() {
      stopHold();
      fog.pointer.cancel();
      edges.pointer.cancel();
      group.pointer.cancel();
      control.pieces.cancel();
    },
    tap(point) {
      if (route.marking) return route.marking.tap(point);
      if (area.choosing) return area.choosing.tap(point);
      if (group.pasting) {
        return group.movePasting({ type: 'pick', cell: cellOfPoint(point, seen.cellPx), map });
      }
      if (!placing) return control.pieces.tap(point);
      movePlacing({ type: 'pick', cell: cellOfPoint(point, seen.cellPx), map });
    },
  };

  const cellOfEvent = (event: MouseEvent, origin: Origin) =>
    cellUnder(seen, { x: origin.left, y: origin.top }, { x: event.clientX, y: event.clientY });

  const dragging = {
    start(piece: NewPiece) {
      dragged.current = piece;
    },
    end() {
      dragged.current = null;
      setPreview(null);
    },
    /** Shows on the map where the piece would land, and nothing where it would not. */
    over(event: DragEvent, origin: Origin) {
      const piece = dragged.current;
      if (!piece) return;
      event.preventDefault();
      const cell = dropOn(cellOfEvent(event, origin), piece, map);
      setPreview((shown) =>
        shown?.cell.x === cell?.x && shown?.cell.y === cell?.y
          ? shown
          : cell
            ? { piece, cell }
            : null,
      );
    },
    drop(event: DragEvent, origin: Origin) {
      const piece = dragged.current;
      if (!piece) return;
      event.preventDefault();
      dragged.current = null;
      setPreview(null);
      const at = dropOn(cellOfEvent(event, origin), piece, map);
      if (at) place(piece, at);
      else control.say(boardFailureMessage({ ok: false, error: 'out_of_bounds' }));
    },
  };

  /** A right click on a token opens its menu, which holds its sheet for anyone and what the game master does for the game master; anywhere else the browser keeps its own. */
  function onContextMenu(event: MouseEvent, origin: Origin) {
    const token = tokenAtCell(cellOfEvent(event, origin));
    if (!token) return;
    event.preventDefault();
    openMenu(token);
  }

  /** Sends the last move of the game master back, once. */
  async function undo() {
    if (!lastMove || control.busy()) return;
    const plan = planUndo(view, lastMove, movement);
    forgetMove();
    if (plan.ok) await control.act(null, () => sendUndo(gateway, board.id, plan));
    else control.say(plan.message);
  }

  /** Sets the townsfolk walking, once for each press; in a combat it says why they do not. */
  async function walkAmbient() {
    if (combat !== null) control.say(boardErrorMessage('in_combat'));
    else await control.act(null, () => sendAmbient(gateway, board.id, view.version));
  }

  /** Shows a token to the players, as the entry of its menu does; one that is not there any more is left alone. */
  function show(tokenId: string) {
    const token = view.tokens.find(({ id }) => id === tokenId);
    if (token) run(token, showCommand(token));
  }

  return {
    isGm,
    undo,
    show,
    ambient: { walk: walkAmbient, still: combat !== null },
    pending,
    placing,
    preview,
    beginPlacing,
    confirmPlacing,
    cancelPlacing,
    onKeyDown,
    group,
    fog,
    edges,
    route,
    area,
    pieces,
    dragging,
    menu: { open, back, dismiss, onContextMenu },
  };
}
