import { useEffect, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import type { View } from '../../application/board/editor/viewport';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint } from '../../application/board/table/cellAt';
import { markPoint, withoutLast } from '../../application/board/table/routeMarking';
import {
  ROUTE_CANCELLED_MESSAGE,
  ROUTE_EMPTIED_MESSAGE,
  ROUTE_FULL_MESSAGE,
  ROUTE_NONE_MESSAGE,
  ROUTE_SAME_MESSAGE,
  routeDroppedMessage,
  routeMarkedMessage,
  routeStartMessage,
} from '../../application/board/table/routeMessages';
import { sendRoute } from '../../application/board/table/tableActions';
import { placingCellMessage } from '../../application/board/table/tableMessages';
import { arrowStep } from '../../application/board/table/tokenControl';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import { useServices } from '../services/ServicesProvider';
import type { TableControl } from './useTableControl';

type Point = { x: number; y: number };

type Inputs = {
  board: BoardSummary;
  scene: BoardScene;
  isGm: boolean;
  seen: View;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

/** The route being drawn for a token, and the cell the keyboard cursor is on. */
type Marking = { token: BoardToken; route: Cell[]; at: Cell };

const NO_PATROLS: ReadonlySet<string> = new Set();

/**
 * The game master marks where a patrol walks: each tap, or each press of Space where the arrow keys have put the
 * cursor, adds a point to the route, drawn in order on the board. Backspace takes the last one away, Enter keeps
 * the route and Escape leaves it as it was. The route is read from the server when the marking begins and sent
 * only when it is kept: nobody but the game master is ever shown it.
 */
export function useRouteMarker({ board, scene, isGm, seen, control, focusMap }: Inputs) {
  const { board: gateway, ambient } = useServices();
  const [patrols, setPatrols] = useState(NO_PATROLS);
  const [marking, setMarking] = useState<Marking | null>(null);
  const { width, height } = scene.map;

  useEffect(() => {
    if (!isGm) return;
    let current = true;
    ambient.scripts().then((scripts) => {
      if (current) {
        setPatrols(new Set(scripts.filter((s) => s.behaviour.kind === 'patrol').map((s) => s.id)));
      }
    });
    return () => {
      current = false;
    };
  }, [ambient, isGm]);

  const inside = (cell: Cell) => cell.x >= 0 && cell.x < width && cell.y >= 0 && cell.y < height;

  async function begin(token: BoardToken) {
    const reply = await gateway.route({ boardId: board.id, tokenId: token.id });
    if (!reply.ok) return control.say(boardFailureMessage(reply));
    const route = reply.value.route;
    setMarking({ token, route, at: route.at(-1) ?? { x: token.x, y: token.y } });
    control.say(routeStartMessage(token.label));
    focusMap();
  }

  function leave(message: string) {
    setMarking(null);
    control.say(message);
    focusMap();
  }

  const cancel = () => leave(ROUTE_CANCELLED_MESSAGE);

  function mark(marking: Marking, cell: Cell) {
    if (!inside(cell)) return;
    const next = markPoint(marking.route, cell);
    if (next.kind === 'added') {
      setMarking({ ...marking, route: next.route, at: cell });
      control.say(routeMarkedMessage(next.route.length, cell));
    } else control.say(next.kind === 'full' ? ROUTE_FULL_MESSAGE : ROUTE_SAME_MESSAGE);
  }

  function removeLast(marking: Marking) {
    if (marking.route.length === 0) return control.say(ROUTE_NONE_MESSAGE);
    const route = withoutLast(marking.route);
    setMarking({ ...marking, route });
    control.say(routeDroppedMessage(route.length));
  }

  function clear(marking: Marking) {
    setMarking({ ...marking, route: [] });
    control.say(ROUTE_EMPTIED_MESSAGE);
  }

  async function save({ token, route }: Marking) {
    const outcome = await control.act(null, () => sendRoute(gateway, board.id, token.id, route));
    if (outcome.done || outcome.reload) {
      setMarking(null);
      focusMap();
    }
  }

  /** The keys of the marking: arrows move the cursor, Space marks, Backspace takes the last point away, Enter keeps the route and Escape leaves. */
  function onKeyDown(marking: Marking, event: KeyboardEvent): boolean {
    if (event.altKey || event.ctrlKey || event.metaKey) return false;
    const step = arrowStep(event.key);
    if (step) {
      event.preventDefault();
      const next = { x: marking.at.x + step.dx, y: marking.at.y + step.dy };
      if (inside(next)) {
        setMarking({ ...marking, at: next });
        control.say(placingCellMessage(next));
      }
      return true;
    }
    const keys: Record<string, () => void> = {
      ' ': () => mark(marking, marking.at),
      Backspace: () => removeLast(marking),
      Enter: () => save(marking),
      Escape: cancel,
    };
    const action = keys[event.key];
    if (!action) return false;
    event.preventDefault();
    action();
    return true;
  }

  return {
    patrols,
    begin,
    /** The route being marked and what can be done with it, or null while none is. */
    marking: marking && {
      token: marking.token,
      points: marking.route,
      at: marking.at,
      removeLast: () => removeLast(marking),
      clear: () => clear(marking),
      save: () => save(marking),
      cancel,
      onKeyDown: (event: KeyboardEvent) => onKeyDown(marking, event),
      tap: (point: Point) => mark(marking, cellOfPoint(point, seen.cellPx)),
    },
  };
}
