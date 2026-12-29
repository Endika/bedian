// Generated from src/server/ai/moveTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { allegianceOf, type BoardToken, toMapToken } from '../../domain/board/BoardToken.ts';
import { asIfOpened, doorsOnTheWay, withOpenDoors } from '../../domain/board/doorsOnTheWay.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { findPath, type Route } from '../../domain/board/findPath.ts';
import { findPathNear } from '../../domain/board/findPathNear.ts';
import type { Trap } from '../../domain/board/GridMap.ts';
import { occupantsFor } from '../../domain/board/occupantsFor.ts';
import { type Box, propBox } from '../../domain/board/props.ts';
import { validateMove } from '../../domain/board/validateMove.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { ChangeMap } from '../board/changeMap.ts';
import type { MoveReply, Stopped } from '../board/moveHandler.ts';
import type { Sprung } from '../board/moveTraps.ts';
import type { LoadedBoard, MoveAttack } from '../board/ports.ts';
import type { Fall } from '../combat/damage.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

export type Walked =
  | (Pick<Extract<MoveReply, { ok: true }>, 'ok' | 'version' | 'cost'> & {
      stopped?: Stopped | null;
      trap?: Sprung | null;
      provoked?: MoveAttack['events'];
    })
  | Extract<MoveReply, { ok: false }>;

export type MoveToolDeps = {
  move(userId: string, body: unknown, key?: string): Promise<Walked>;
  movementFor: ByProfile<MovementPolicy>;
  changeMap: ChangeMap;
  /** During a combat nobody opens a door they do not reach. */
  combats: { current(campaignId: string): Promise<unknown> };
};

/** `why` only when everybody saw it. */
const stoppedData = (stopped: Stopped | null | undefined): ResultData =>
  !stopped
    ? {}
    : {
        stopped: true,
        stoppedAtX: stopped.x,
        stoppedAtY: stopped.y,
        ...(stopped.why === null ? {} : { stoppedBecause: stopped.why }),
      };

const TRAP_DONE =
  'its saving throws and its damage are rolled and written already: tell how it goes off, as what trapIs says and nothing else, and whom it hurts, and send no roll, force_save or apply_damage for it. Whoever has no "fell" is still up';
const TRAP_IS_YOURS = 'the map does not say what it does: that is yours to play';

const TRAP_PENDING =
  'the server has yet to write what it does and will do it by itself: tell only that it goes off, and send no roll, force_save or apply_damage for it';

/** Without it a burst of fire is told as a poisoned needle. */
const natureOf = ({ damageTypeId, conditionId, burstFeet }: Trap): string =>
  [damageTypeId, conditionId, burstFeet && `a burst of ${burstFeet} feet around it`]
    .filter(Boolean)
    .join(', ');

/** What the trap did, so that nobody rolls it again. */
export const trapData = (sprung: Sprung | null | undefined): ResultData => {
  if (!sprung) return {};
  const { name, trap, harm } = sprung;
  const hurts = trap && (trap.damage || trap.conditionId);
  return {
    trapWentOff: name || 'a trap',
    ...(hurts && { trapIs: natureOf(trap) }),
    ...(harm && { trapDid: (harm.saves as string) ?? JSON.stringify(harm) }),
    trapNote: harm ? TRAP_DONE : hurts ? TRAP_PENDING : TRAP_IS_YOURS,
  };
};

const DID_WALK =
  'it did walk, and is now on that cell, where its movement ran out: tell how far it got, never that it stayed where it was';

const outOfMovement = (end: Cell, short: boolean): ResultData =>
  short
    ? {
        stopped: true,
        stoppedAtX: end.x,
        stoppedAtY: end.y,
        stoppedBecause: 'no_movement_left',
        walkNote: DID_WALK,
      }
    : {};

type AttackLine = {
  who: { name: string } | null;
  outcome?: string;
  damage?: { total: number };
};

const FALLS = new Set<unknown>(['down', 'dying', 'dead'] satisfies Fall[]);
const ATTACKS_TOO =
  'narrate these attacks too: whoever walked is still up, and went on to where it stands now. You do not know the hit points it has left: tell no number of them';
const FELL_ON_THE_WAY =
  'narrate these attacks too, and that they bring down whoever walked: it lies at 0 hit points where it stopped and does nothing more in this turn';

/** Attacks the walk provoked have already happened, and are reported so they get told. */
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

type Way = Route & { behind?: boolean };
type Planned = { ok: true; route: Way } | { ok: false; error: string };

/** It ends where it should, and not at the other side of a wall. */
const arrives = (planned: Planned): boolean => planned.ok && !planned.route.behind;

const contextOf = (board: LoadedBoard, token: BoardToken) => ({
  remainingFeet: token.speedFeet,
  allegiance: allegianceOf(token.side),
  occupants: occupantsFor(board.tokens, allegianceOf(token.side)),
});

function boxOf({ tokens, map }: LoadedBoard, id: unknown): Box | null {
  const token = tokens.find((one) => one.id === id);
  if (token) return { x: token.x, y: token.y, width: token.size, height: token.size };
  const prop = map.props?.find((one) => one.id === id);
  return prop ? propBox(prop) : null;
}

function routeFor(
  { args }: ToolCall,
  board: LoadedBoard,
  token: BoardToken,
  policy: MovementPolicy,
): Planned {
  const map = { ...board.map, tokens: board.tokens.map(toMapToken) };
  const mover = toMapToken(token);
  const rules = contextOf(board, token);
  const found = (route: Way | null, none: string) => {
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

export const LOCKED_DOOR =
  'a locked door is in the way: tell it, and let the players open it with a key, a check or by force; once they have, move with "unlock": true';

const NO_ROOM_NEAR =
  'every cell beside it is taken or closed off: use an attack that reaches it from here, go for somebody else, or stay put';

const refusal = (call: ToolCall, reply: Extract<Walked, { ok: false }>): ToolResult =>
  reply.error === 'move_refused'
    ? fail(call, reply.error, { reason: reply.reason, step: reply.step })
    : fail(call, reply.error);

/** Without `free`, a token short of movement walks as far as it gets. */
export function createMoveTool({ move, movementFor, changeMap, combats }: MoveToolDeps) {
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
    const opening = arrives(plain) ? plain : throughDoors(call.args.unlock === true);
    if (!arrives(opening) && arrives(throughDoors(true))) {
      return fail(call, 'door_locked', {}, LOCKED_DOOR);
    }
    if (!opening.ok) {
      const why = opening.error === 'no_route_near' ? NO_ROOM_NEAR : undefined;
      return fail(call, opening.error, {}, why);
    }
    const { path } = opening.route;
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
      const opened = await changeMap(board, withOpenDoors(board.map, doors));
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
    const { version, cost, stopped, trap, provoked } = reply;
    return succeed(call, {
      version,
      cost,
      ...(doors.length > 0 ? { openedDoors: doors.length } : {}),
      ...outOfMovement(cells.at(-1) as Cell, cells.length < path.length),
      ...stoppedData(stopped),
      ...trapData(trap),
      ...provokedData(provoked),
    });
  };
}
