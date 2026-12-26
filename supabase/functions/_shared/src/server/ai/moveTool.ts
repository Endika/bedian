// Generated from src/server/ai/moveTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import { asIfOpened, doorsOnTheWay } from '../../domain/board/doorsOnTheWay.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { findPath, type Route } from '../../domain/board/findPath.ts';
import { findPathNear } from '../../domain/board/findPathNear.ts';
import { occupantsFor } from '../../domain/board/occupantsFor.ts';
import { type Box, propBox } from '../../domain/board/props.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { MoveReply, Stopped } from '../board/moveHandler.ts';
import type { OpenDoors } from '../board/openDoors.ts';
import type { LoadedBoard, MoveAttack } from '../board/ports.ts';
import type { Fall } from '../combat/damage.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

/** What a move answers to the tools: what the browser is told and, when the walk ended short, where and why. */
export type Walked =
  | (Pick<Extract<MoveReply, { ok: true }>, 'ok' | 'version' | 'cost'> & {
      stopped?: Stopped | null;
      provoked?: MoveAttack['events'];
    })
  | Extract<MoveReply, { ok: false }>;

export type MoveToolDeps = {
  /** The move use case, which decides alone whether a move is allowed. */
  move(userId: string, body: unknown, key?: string): Promise<Walked>;
  movementFor: ByProfile<MovementPolicy>;
  openDoors: OpenDoors;
  /** The combat that runs at the table, if any: nobody opens then a door they do not reach. */
  combats: { current(campaignId: string): Promise<unknown> };
};

/** Where a walk ended short, and why when everybody saw why. */
const stoppedData = (stopped: Stopped | null | undefined): ResultData =>
  !stopped
    ? {}
    : {
        stopped: true,
        stoppedAtX: stopped.x,
        stoppedAtY: stopped.y,
        ...(stopped.why === null ? {} : { stoppedBecause: stopped.why }),
      };

/** Where a walk ended because the token had no movement left, or nothing for one that got there. */
const outOfMovement = (end: Cell, short: boolean): ResultData =>
  short
    ? { stopped: true, stoppedAtX: end.x, stoppedAtY: end.y, stoppedBecause: 'no_movement_left' }
    : {};

type AttackLine = {
  who: { name: string } | null;
  outcome?: string;
  damage?: { total: number };
};

const FALLS = new Set<unknown>(['down', 'dying', 'dead'] satisfies Fall[]);
const ATTACKS_TOO = 'narrate these attacks too';
const FELL_ON_THE_WAY =
  'narrate these attacks too, and that they bring down whoever walked: it lies at 0 hit points where it stopped and does nothing more in this turn';

/** The attacks the walk provoked, as the table reads them, so that they are told: they have happened already. */
function provokedData(events: MoveAttack['events'] | undefined): ResultData {
  const attacks = events
    ?.filter(({ kind, visibility }) => kind === 'combat_roll' && visibility === 'all')
    .map(({ body }) => {
      const { who, outcome, damage } = body as AttackLine;
      return { by: who?.name ?? 'a creature not seen', outcome, damage: damage?.total ?? 0 };
    });
  if (!attacks?.length) return {};
  const fell = events
    ?.map(({ body }) => (body as { what?: unknown }).what)
    .find((what) => FALLS.has(what)) as string | undefined;
  return {
    attackedOnTheWay: JSON.stringify(attacks),
    ...(fell === undefined ? { note: ATTACKS_TOO } : { fell, note: FELL_ON_THE_WAY }),
  };
}

const cellOf = ({ x, y }: ToolCall['args']) => ({ x: x as number, y: y as number });

type Planned = { ok: true; route: Route } | { ok: false; error: string };

const contextOf = (board: LoadedBoard, token: BoardToken) => ({
  remainingFeet: token.speedFeet,
  allegiance: allegianceOf(token.side),
  occupants: occupantsFor(board.tokens, allegianceOf(token.side)),
});

/** The cells taken by the token or the object of the board that has the id. */
function boxOf({ tokens, map }: LoadedBoard, id: unknown): Box | null {
  const token = tokens.find((one) => one.id === id);
  if (token) return { x: token.x, y: token.y, width: token.size, height: token.size };
  const prop = map.props?.find((one) => one.id === id);
  return prop ? propBox(prop) : null;
}

/** The way of `token` to the cell or next to the token or the object the call names, or why there is none to walk. */
function routeFor(
  { args }: ToolCall,
  board: LoadedBoard,
  token: BoardToken,
  policy: MovementPolicy,
): Planned {
  const map = { ...board.map, tokens: board.tokens.map(toMapToken) };
  const mover = toMapToken(token);
  const rules = contextOf(board, token);
  const found = (route: Route | null, none: string) => {
    if (!route) return { ok: false, error: none } as const;
    return route.path.length === 0
      ? ({ ok: false, error: 'already_there' } as const)
      : ({ ok: true, route } as const);
  };
  if (args.near === undefined) {
    return found(findPath(map, mover, cellOf(args), policy, rules), 'no_route');
  }
  if (args.near === token.id) return { ok: false, error: 'near_itself' };
  const target = boxOf(board, args.near);
  if (!target) return { ok: false, error: 'near_not_found' };
  return found(findPathNear(map, mover, target, policy, rules), 'no_route_near');
}

const LOCKED_DOOR =
  'a locked door is in the way: tell it, and let the players open it with a key, a check or by force; once they have, move with "unlock": true';

const NO_ROOM_NEAR =
  'every cell beside it is taken or closed off: use an attack that reaches it from here, go for somebody else, or stay put';

const refusal = (call: ToolCall, reply: Extract<Walked, { ok: false }>): ToolResult =>
  reply.error === 'move_refused'
    ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
    : fail(call, reply.error);

/**
 * Walks a token along the way it finds, opening the doors it comes to, or puts it on a cell when the call says `free`.
 * One that has no movement left to get there walks as far as it gets.
 */
export function createMoveTool({ move, movementFor, openDoors, combats }: MoveToolDeps) {
  return async (
    context: ToolContext,
    call: ToolCall,
    board: LoadedBoard,
    token: BoardToken,
  ): Promise<ToolResult> => {
    const request = { boardId: board.id, tokenId: token.id, version: board.version };
    if (call.args.free === true) {
      if (call.args.near !== undefined) return fail(call, 'free_needs_cell');
      const freed = await move(context.userId, {
        ...request,
        path: [cellOf(call.args)],
        free: true,
      });
      return freed.ok
        ? succeed(call, { version: freed.version, cost: freed.cost })
        : refusal(call, freed);
    }
    const policy = movementFor(board.profileId);
    if (!policy) return fail(call, 'unavailable');
    const throughDoors = (locked: boolean) =>
      routeFor(call, { ...board, map: asIfOpened(board.map, locked) }, token, policy);
    const plain = routeFor(call, board, token, policy);
    const planned = plain.ok ? plain : throughDoors(call.args.unlock === true);
    if (!planned.ok) {
      return throughDoors(true).ok
        ? fail(call, 'door_locked', {}, LOCKED_DOOR)
        : fail(
            call,
            planned.error,
            {},
            planned.error === 'no_route_near' ? NO_ROOM_NEAR : undefined,
          );
    }
    const { path } = planned.route;
    const mover = toMapToken(token);
    let cells: readonly Cell[] = path;
    if ((await combats.current(context.campaignId)) !== null) {
      const map = { ...asIfOpened(board.map, true), tokens: board.tokens.map(toMapToken) };
      const judge = () => validateMove(map, mover, cells, policy, contextOf(board, token));
      for (let judged = judge(); !judged.ok; judged = judge()) {
        cells = cells.slice(0, judged.error.step);
      }
      if (cells.length === 0) return fail(call, 'move_refused', { reason: 'too_far', step: 0 });
    }
    const doors = doorsOnTheWay(board.map, mover, cells).map(({ edge }) => edge);
    let { version: at } = board;
    if (doors.length > 0) {
      const opened = await openDoors(board, doors);
      if (!opened.ok) return fail(call, opened.error);
      at = opened.version;
    }
    const walk = () =>
      move(context.userId, { ...request, version: at, path: cells }, context.callKey);
    let reply = await walk();
    while (
      !reply.ok &&
      reply.error === 'move_refused' &&
      (reply.reason === 'too_far' || cells.length < path.length)
    ) {
      cells = cells.slice(0, reply.step);
      if (cells.length === 0) break;
      reply = await walk();
    }
    if (!reply.ok) return refusal(call, reply);
    const { version, cost, stopped, provoked } = reply;
    return succeed(call, {
      version,
      cost,
      ...(doors.length > 0 ? { openedDoors: doors.length } : {}),
      ...outOfMovement(cells.at(-1) as Cell, cells.length < path.length),
      ...stoppedData(stopped),
      ...provokedData(provoked),
    });
  };
}
