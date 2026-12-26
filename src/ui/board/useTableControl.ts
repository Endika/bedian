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

/** `version` is the board's when picked up, so a move is judged against what the person saw. */
export type Carry = { token: BoardToken; version: number; grip: Cell; goal: Cell; plan: MovePlan };

/** For an action asked while another is under way. */
const DROPPED: Outcome = { message: '', reload: false };

export type Aim = { pick(tokenId: string): void };

export type Sent = { token: BoardToken; goal: Cell };

export type TableControl = {
  selected: BoardToken | null;
  carry: Carry | null;
  sent: Sent | null;
  /** Doors next to the chosen token, or else the person's own. */
  doors: NearDoor[];
  /** Touched by the game master and still undecided. */
  secretDoor: EdgeAddress | null;
  reveal(edge: EdgeAddress, open: boolean): Promise<Outcome>;
  dismissSecretDoor(): void;
  /** Also read by the screen reader. */
  message: string;
  /** Changes each time, even for the same words. */
  messageSeq: number;
  pieces: PieceHandlers;
  onKeyDown(event: KeyboardEvent): void;
  /** Until the action is done and the board reloaded, nothing else is taken. */
  busy(): boolean;
  act(pending: Sent | null, act: () => Promise<Outcome>): Promise<Outcome>;
  select(id: string | null): void;
  say(message: string): void;
};

type Inputs = {
  board: BoardSummary;
  view: ViewAnswer;
  scene: BoardScene;
  userId: string;
  role: CampaignRole | null;
  unit: DistanceUnit;
  /** Moves ignore walls, terrain and distance. */
  freeMove: boolean;
  /** Screen pixels per cell. */
  cellPx: number;
  /** A creature in turn walks only what is left of its turn. */
  combat: CombatView | null;
  aim: Aim | null;
  reload(): Promise<void>;
  /** Where the token was, and the board version once done. */
  onMoved(move: LastMove): void;
  /** So any move recorded for undo is out of date. */
  onChanged(): void;
};

/** Nothing is applied here: the board is reloaded from what the server says. */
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

  /** `grip` is how many cells from its corner the token is held. */
  const goalOf = (point: Point, grip: Cell): Cell => {
    const cell = cellOf(point);
    return { x: cell.x - grip.x, y: cell.y - grip.y };
  };

  /** An action asked meanwhile is dropped. */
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
