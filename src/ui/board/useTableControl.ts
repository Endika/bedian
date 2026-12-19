import { useRef, useState } from 'preact/hooks';
import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellOfPoint } from '../../application/board/table/cellAt';
import { doorAtPoint } from '../../application/board/table/doorAtPoint';
import {
  chooseDoor,
  type NearDoor,
  nearDoors,
  type Side,
} from '../../application/board/table/nearDoors';
import {
  type MovePlan,
  planFreeMove,
  planMove,
  planStep,
} from '../../application/board/table/planMove';
import {
  type Outcome,
  refusalOf,
  sendDoor,
  sendMove,
  sendReveal,
} from '../../application/board/table/tableActions';
import {
  droppedMessage,
  FAR_DOOR_MESSAGE,
  gmSelectedMessage,
  NO_DOOR_MESSAGE,
  NO_TOKEN_MESSAGE,
  NO_TOKEN_TO_PICK_MESSAGE,
  PICK_FIRST_MESSAGE,
  selectedMessage,
  WHICH_DOOR_MESSAGE,
} from '../../application/board/table/tableMessages';
import { arrowStep, mayMove, nextToken, tokenAt } from '../../application/board/table/tokenControl';
import type { LastMove } from '../../application/board/table/undo';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { CombatView } from '../../application/combat/CombatGateway';
import { turnMovement } from '../../application/combat/turnOfCombat';
import type { BoardToken } from '../../domain/board/BoardToken';
import { edgeAt } from '../../domain/board/doors';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { PieceHandlers } from '../maps/MapCanvas';
import { useServices } from '../services/ServicesProvider';

/**
 * A token being carried: as it was when it was taken, with the version of the board then, so that a
 * move is judged against what the person saw, and the cell it would land on with the route there.
 */
export type Carry = { token: BoardToken; version: number; grip: Cell; goal: Cell; plan: MovePlan };

/** What an action asked while another is under way comes to: nothing, and nothing is said. */
const DROPPED: Outcome = { message: '', reload: false };

/** While the person chooses the target of an attack, a tap on a creature of the board is that choice, not the pick-up of a token. */
export type Aim = { pick(tokenId: string): void };

/** A move sent and not yet answered. */
export type Sent = { token: BoardToken; goal: Cell };

export type TableControl = {
  selected: BoardToken | null;
  carry: Carry | null;
  sent: Sent | null;
  /** The doors that the chosen token, or else the person's own, stands against. */
  doors: NearDoor[];
  /** The secret door that the game master has touched and has yet to decide on. */
  secretDoor: EdgeAddress | null;
  /** Finds the secret door at `edge`, and opens it too when `open`. */
  reveal(edge: EdgeAddress, open: boolean): Promise<Outcome>;
  dismissSecretDoor(): void;
  /** What happened last, for everyone, with the screen reader as well. */
  message: string;
  /** Changes each time something is said, even the same words. */
  messageSeq: number;
  pieces: PieceHandlers;
  onKeyDown(event: KeyboardEvent): void;
  /** Whether an action is under way: until it is done and the board is loaded again nothing else is taken. */
  busy(): boolean;
  /** Sends an action of the game master's and waits for the board to be loaded again; see `settle`. */
  act(pending: Sent | null, act: () => Promise<Outcome>): Promise<Outcome>;
  /** Chooses a token, or none. */
  select(id: string | null): void;
  /** Tells everyone, with the screen reader as well, what happened. */
  say(message: string): void;
};

type Inputs = {
  board: BoardSummary;
  view: ViewAnswer;
  scene: BoardScene;
  userId: string;
  role: CampaignRole | null;
  unit: DistanceUnit;
  /** Whether the game master moves tokens freely, ignoring walls, terrain and distance. */
  freeMove: boolean;
  /** Pixels of a cell on screen, to tell which cell a point is in. */
  cellPx: number;
  /** The combat of the table, if there is one: a creature in turn walks only what is left of its turn. */
  combat: CombatView | null;
  /** Set while the person chooses the target of an attack. */
  aim: Aim | null;
  reload(): Promise<void>;
  /** The game master moved a token: where it was and the version of the board once done. */
  onMoved(move: LastMove): void;
  /** Something was accepted by the server, so any move recorded to undo is out of date. */
  onChanged(): void;
};

/**
 * What a person does with the pieces of the table: picks one up and carries it, taps a door, or does
 * the same from the keyboard. Nothing is applied here: a move or a door is sent, and the board is
 * loaded again from what the server says.
 */
export function useTableControl({
  board,
  view,
  scene,
  userId,
  role,
  unit,
  freeMove,
  cellPx,
  combat,
  aim,
  reload,
  onMoved,
  onChanged,
}: Inputs): TableControl {
  const { board: gateway, movement, combatRules } = useServices();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [note, setNote] = useState({ text: '', seq: 0 });
  const setMessage = (text: string) => setNote((last) => ({ text, seq: last.seq + 1 }));
  const [facing, setFacing] = useState<Side | null>(null);
  const [asked, setAsked] = useState<EdgeAddress | null>(null);
  const working = useRef(false);

  const selected = view.tokens.find((token) => token.id === selectedId) ?? null;
  const actor = selected ?? scene.mine;
  const doors = actor ? nearDoors(view, actor, role === 'gm') : [];
  const secretDoor = asked && edgeAt(view.map, asked)?.kind === 'secretDoor' ? asked : null;
  const cellOf = (point: Point): Cell => cellOfPoint(point, cellPx);

  /** The top left cell that a token held by `grip` cells from its corner has under a point. */
  const goalOf = (point: Point, grip: Cell): Cell => {
    const cell = cellOf(point);
    return { x: cell.x - grip.x, y: cell.y - grip.y };
  };

  /** Sends the action and waits: until the board is loaded again nothing else is taken, and an action asked meanwhile is dropped. */
  async function settle(pending: Sent | null, act: () => Promise<Outcome>): Promise<Outcome> {
    if (working.current) return DROPPED;
    working.current = true;
    setSent(pending);
    setMessage('');
    const outcome = await act();
    if (outcome.version !== undefined) onChanged();
    if (outcome.reload) await reload();
    working.current = false;
    setSent(null);
    setMessage(outcome.message);
    return outcome;
  }

  async function walk(
    token: BoardToken,
    plan: Exclude<MovePlan, { kind: 'stay' }>,
    version: number,
  ) {
    if (plan.kind !== 'go') {
      setMessage(refusalOf(plan, unit));
      return;
    }
    const goal = plan.path.at(-1) as Cell;
    const mover = token.ownerId === userId ? null : token.label;
    const free = plan.free === true;
    const outcome = await settle({ token, goal }, () =>
      sendMove(gateway, board.id, version, token.id, plan.path, mover, unit, free),
    );
    if (role === 'gm' && !free && outcome.version !== undefined) {
      onMoved({ tokenId: token.id, from: { x: token.x, y: token.y }, version: outcome.version });
    }
  }

  function workDoorAt(point: Point) {
    const door = doorAtPoint(view.map, point, cellPx, role === 'gm');
    if (!door) return;
    if (door.secret) {
      setAsked(door.edge);
      return;
    }
    const reachable = doors.some(
      ({ edge }) => edge.axis === door.edge.axis && edge.index === door.edge.index,
    );
    if (role !== 'gm' && !reachable) {
      setMessage(FAR_DOOR_MESSAGE);
      return;
    }
    return settle(null, () => sendDoor(gateway, board.id, door));
  }

  function planFor(token: BoardToken, goal: Cell): MovePlan {
    return role === 'gm' && freeMove
      ? planFreeMove(token, goal)
      : planMove(view, token, goal, movement, turnMovement(combat, token.id), combatRules);
  }

  const pieces: PieceHandlers = {
    grab(point) {
      if (working.current) return false;
      if (aim) {
        const aimed = tokenAt(scene.map.tokens, cellOf(point));
        if (!aimed) return false;
        aim.pick(aimed.id);
        return true;
      }
      const under = tokenAt(scene.map.tokens, cellOf(point));
      const token = under && view.tokens.find((candidate) => candidate.id === under.id);
      if (!token || !mayMove(token, userId, role)) return false;
      const cell = cellOf(point);
      if (selectedId !== token.id) setMessage(selectedMessage(token.label));
      setSelectedId(token.id);
      setCarry({
        token,
        version: view.version,
        grip: { x: cell.x - token.x, y: cell.y - token.y },
        goal: { x: token.x, y: token.y },
        plan: { kind: 'stay' },
      });
      return true;
    },
    drag(point) {
      if (!carry) return;
      const now = view.tokens.find((candidate) => candidate.id === carry.token.id);
      if (!now || now.x !== carry.token.x || now.y !== carry.token.y) {
        setCarry(null);
        setMessage(boardFailureMessage({ ok: false, error: 'stale_version' }));
        return;
      }
      const goal = goalOf(point, carry.grip);
      // Stryker disable next-line ConditionalExpression: planning again for the same cell gives the same plan, so skipping it only saves a search
      if (goal.x === carry.goal.x && goal.y === carry.goal.y) return;
      setCarry({ ...carry, goal, plan: planFor(carry.token, goal) });
    },
    drop(point) {
      if (!carry) return;
      const goal = goalOf(point, carry.grip);
      setCarry(null);
      const plan = planFor(carry.token, goal);
      if (plan.kind === 'stay') return workDoorAt(point);
      return walk(carry.token, plan, carry.version);
    },
    cancel() {
      setCarry(null);
    },
    tap(point) {
      if (working.current) return;
      return workDoorAt(point);
    },
  };

  /** The game master goes through the tokens in sight, one by one, with Enter. */
  function pick(direction: 1 | -1) {
    const next = nextToken(scene.map.tokens, selectedId, direction);
    setSelectedId(next?.id ?? null);
    setMessage(next ? gmSelectedMessage(next) : NO_TOKEN_TO_PICK_MESSAGE);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = selected ? arrowStep(event.key) : null;
    const key = event.key.toLowerCase();
    const asked =
      event.key === 'Enter' || key === 'p' || step !== null || (event.key === 'Escape' && selected);
    if (!asked) return;
    event.preventDefault();
    if (working.current) return;
    if (event.key === 'Enter') {
      if (role === 'gm') return pick(event.shiftKey ? -1 : 1);
      if (selected) return;
      setSelectedId(scene.mine?.id ?? null);
      setMessage(scene.mine ? selectedMessage(scene.mine.label) : NO_TOKEN_MESSAGE);
      return;
    }
    if (selected && event.key === 'Escape') {
      setSelectedId(null);
      setCarry(null);
      setMessage(droppedMessage(selected.label));
      return;
    }
    if (selected && step) {
      setFacing(step.side);
      return walk(
        selected,
        planStep(view, selected, step, movement, turnMovement(combat, selected.id), combatRules),
        view.version,
      );
    }
    if (!actor) {
      setMessage(role === 'gm' ? PICK_FIRST_MESSAGE : NO_TOKEN_MESSAGE);
      return;
    }
    const chosen = chooseDoor(doors, facing);
    if (!chosen.ok) {
      setMessage(chosen.reason === 'none' ? NO_DOOR_MESSAGE : WHICH_DOOR_MESSAGE);
      return;
    }
    if (chosen.door.secret) {
      setAsked(chosen.door.edge);
      return;
    }
    return settle(null, () => sendDoor(gateway, board.id, chosen.door));
  }

  /** Finds the secret door at `edge`, and opens it as well if `open`. */
  function reveal(edge: EdgeAddress, open: boolean) {
    setAsked(null);
    return settle(null, () => sendReveal(gateway, board.id, edge, open));
  }

  return {
    selected,
    carry,
    sent,
    doors,
    secretDoor,
    reveal,
    dismissSecretDoor: () => setAsked(null),
    message: note.text,
    messageSeq: note.seq,
    pieces,
    onKeyDown,
    busy: () => working.current,
    act: settle,
    select: setSelectedId,
    say: setMessage,
  };
}
