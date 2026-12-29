// Generated from src/server/combat/castTargets.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type AreaTemplate, areaCells, cellCode, cellOfCode } from '../../domain/board/areaCells.ts';
import { allegianceOf, type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet, type Footprint, nearestCell } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { canFight, statusOf } from '../../domain/board/vitalStatus.ts';
import type { SpellArea } from '../../domain/rules/RuleProfile.ts';
import type { ActContext, ActError, ActRefusal } from './actContext.ts';
import { clearLine, unsheltered } from './reach.ts';

type Refused = ActRefusal;

export const refused = (error: ActError): Refused => ({ ok: false, error });

function reached(map: GridMap, from: Footprint, to: Footprint, feet: number): Refused | null {
  if (distanceFeet(map, from, to) > feet) return refused('out_of_range');
  return clearLine(map, from, to) ? null : refused('no_line_of_sight');
}

export const canHeal = (token: BoardToken): boolean =>
  token.copyOf === null && token.hpCurrent !== null && statusOf(token) !== 'dead';

const canHarm = (caster: BoardToken) => (token: BoardToken) =>
  token.id !== caster.id && canFight(token);

/** The creatures it is aimed at, as they were named. */
export function aimedAt(
  { state, member, role }: ActContext,
  ids: readonly string[],
  { rangeFeet, heals }: { rangeFeet: number; heals: boolean },
): { ok: true; targets: BoardToken[] } | Refused {
  const { map, tokens } = state.board;
  const { token: caster } = member;
  const fits = heals ? canHeal : canHarm(caster);
  const targets: BoardToken[] = [];
  for (const id of ids) {
    const token = tokens.find((one) => one.id === id);
    if (!token || (role === 'player' && !isShownToPlayers(token))) {
      return refused('target_not_found');
    }
    if (!fits(token)) return refused('invalid_target');
    const far = reached(map, caster, token, rangeFeet);
    if (far) return far;
    targets.push(token);
  }
  return { ok: true, targets };
}

/** The nearest foe that the group sees within `leapFeet` of the one just hit, and not in `hit`. */
export function leapFrom(
  { state, member }: ActContext,
  from: BoardToken,
  { rangeFeet, leapFeet }: { rangeFeet: number; leapFeet: number },
  hit: readonly string[],
): BoardToken | undefined {
  const { map, tokens } = state.board;
  const { token: caster } = member;
  const feetTo = (token: BoardToken) => distanceFeet(map, from, token);
  return tokens
    .filter(
      (token) =>
        !hit.includes(token.id) &&
        token.copyOf === null &&
        allegianceOf(token.side) !== allegianceOf(caster.side) &&
        canFight(token) &&
        isShownToPlayers(token) &&
        feetTo(token) <= leapFeet &&
        reached(map, caster, token, rangeFeet) === null,
    )
    .sort((a, b) => feetTo(a) - feetTo(b))[0];
}

/** The free cell where something sent there comes to rest: that one, or the next to it closest to its caster. */
export function restsBy(
  { state, member }: ActContext,
  at: Cell,
  rangeFeet: number,
): Cell | undefined {
  const { map, tokens } = state.board;
  const { token: caster } = member;
  const spot = ({ x, y }: Cell) => ({ x, y, size: 1 });
  const from = (cell: Cell) => distanceFeet(map, caster, spot(cell));
  const steps = [0, -1, 1];
  const [own, ...around] = steps.flatMap((dy) =>
    steps.map((dx) => ({ x: at.x + dx, y: at.y + dy })),
  );
  return [own as Cell, ...around.sort((a, b) => from(a) - from(b))].find(
    (cell) =>
      refusalToPlace(map, tokens, 1, cell) === null &&
      reached(map, caster, spot(cell), rangeFeet) === null &&
      clearLine(map, spot(at), spot(cell)),
  );
}

const side = (from: number, size: number, to: number, cells: number): number => {
  const before = Math.floor((cells - 1) / 2);
  if (to < from) return from - (cells - before);
  return to >= from + size ? from + size + before : from;
};

/** A cube goes next to its caster, on the side it is aimed at. */
const beside = ({ x, y, size }: Footprint, aim: Cell, cells: number): Cell => ({
  x: side(x, size, aim.x, cells),
  y: side(y, size, aim.y, cells),
});

/** A cone and a line start at their caster. */
const fromIt = (
  { cellFeet }: GridMap,
  caster: BoardToken,
  { shape, feet }: SpellArea,
  aim: Cell,
): AreaTemplate =>
  shape === 'cube'
    ? { shape, feet, ...beside(caster, aim, Math.round(feet / cellFeet)) }
    : { shape, feet, x: caster.x, y: caster.y, aim };

const isOn = ({ width, height }: GridMap, { x, y }: Cell): boolean => x < width && y < height;

type Caught = { ok: true; at: Cell; cells: number[]; targets: BoardToken[] };

export type Falls = {
  area: SpellArea;
  rangeFeet: number;
  spares: number;
  /** It stays there, so it may be sent where there is nobody yet. */
  stays: boolean;
};

export const isFriendSeen = (token: BoardToken): boolean =>
  token.side !== 'foe' && isShownToPlayers(token);

/** Where the area falls and whom it catches, friends too; a wall shelters who is behind it. */
export function caughtIn(
  { state, member }: ActContext,
  { area, rangeFeet, spares, stays }: Falls,
  aim: { point: Cell } | { target: BoardToken },
): Caught | Refused {
  const { map, tokens } = state.board;
  const { token: caster } = member;
  const point = 'point' in aim ? aim.point : nearestCell(caster, aim.target);
  if (!isOn(map, point)) return refused('invalid_request');
  const fromCaster = rangeFeet === 0;
  const spot = { ...point, size: 1 };
  const far = fromCaster ? null : reached(map, caster, spot, rangeFeet);
  if (far) return far;
  if (fromCaster && distanceFeet(map, caster, spot) === 0) return refused('invalid_request');

  const cells = areaCells(
    fromCaster ? fromIt(map, caster, area, point) : { ...area, ...point },
    map,
  );
  const origin = fromCaster ? caster : spot;
  const inside = tokens.filter(
    (token) =>
      !(fromCaster && token.id === caster.id) &&
      cells.some((code) => distanceFeet(map, { ...cellOfCode(code), size: 1 }, token) === 0),
  );
  const caught = inside.filter((token) => clearLine(map, origin, token));
  if ('target' in aim && !caught.includes(aim.target)) {
    return refused(inside.includes(aim.target) ? 'no_line_of_sight' : 'out_of_range');
  }
  const spared = caught.filter(isFriendSeen).slice(0, spares);
  const targets = caught.filter(
    (token) => token.copyOf === null && canFight(token) && !spared.includes(token),
  );
  return targets.length === 0 && !stays
    ? refused('nobody_there')
    : { ok: true, at: point, cells: unsheltered(map, origin, cells), targets };
}

/** Every cell in reading order, or the nearest to that one first. */
function cellsFrom(map: GridMap, near: Cell | undefined): Cell[] {
  const cells = Array.from({ length: map.width * map.height }, (_, cell) => ({
    x: cell % map.width,
    y: Math.floor(cell / map.width),
  }));
  // Stryker disable next-line ConditionalExpression: equivalent, with no cell to measure from the order stays
  if (!near) return cells;
  const feet = (cell: Cell) => distanceFeet(map, { ...near, size: 1 }, { ...cell, size: 1 });
  return cells.sort((one, other) => feet(one) - feet(other));
}

/**
 * The fewest friends, and then the most foes, of those the group sees; never where there is no foe.
 * With a `target` it always catches it, and falls as near to it as it can.
 */
export function bestCaught(ctx: ActContext, falls: Falls, target?: BoardToken): Caught | Refused {
  const { board } = ctx.state;
  let best: { caught: Caught; friends: number; foes: number } | null = null;
  for (const point of cellsFrom(board.map, target && nearestCell(ctx.member.token, target))) {
    const caught = caughtIn(ctx, falls, { point });
    if (!caught.ok) continue;
    const seen = caught.targets.filter(isShownToPlayers);
    const foes = seen.filter(({ side }) => side === 'foe').length;
    const friends = seen.length - foes;
    if (target ? !caught.targets.includes(target) : foes === 0) continue;
    if (!best || friends < best.friends || (friends === best.friends && foes > best.foes)) {
      best = { caught, friends, foes };
    }
  }
  return best?.caught ?? (target ? caughtIn(ctx, falls, { target }) : refused('nobody_there'));
}

/** Each may try hundreds of aims, and somebody waits. */
const TRIED = 60;

/** Whether going there leaves the side of a foe in sight, which may strike at who does. */
const leavesAFoe =
  ({ map, tokens }: ActContext['state']['board'], caster: BoardToken) =>
  (cell: Cell): boolean =>
    tokens.some(
      (foe) =>
        foe.side === 'foe' &&
        isShownToPlayers(foe) &&
        canFight(foe) &&
        distanceFeet(map, caster, foe) <= map.cellFeet &&
        distanceFeet(map, { ...cell, size: caster.size }, foe) > map.cellFeet,
    );

/**
 * The free cells that its caster sees within `feet`, so `works` with it standing there: first those
 * where it walks away from no foe, and then the nearest.
 */
export function spotsWhere<Ctx extends ActContext>(
  ctx: Ctx,
  feet: number,
  count: number,
  works: (moved: Ctx) => boolean,
): Cell[] {
  const { map, tokens } = ctx.state.board;
  const { token: caster } = ctx.member;
  const others = tokens.filter(({ id }) => id !== caster.id);
  const near = cellsFrom(map, caster).filter(
    (cell) =>
      distanceFeet(map, caster, { ...cell, size: caster.size }) <= feet &&
      refusalToPlace(map, others, caster.size, cell) === null,
  );
  const risky = near.filter(leavesAFoe(ctx.state.board, caster));
  const safeFirst = [...near.filter((cell) => !risky.includes(cell)), ...risky];
  const seen = unsheltered(map, caster, safeFirst.map(cellCode));
  const spots: Cell[] = [];
  for (const code of seen.slice(0, TRIED)) {
    const token = { ...caster, ...cellOfCode(code) };
    const board = { ...ctx.state.board, tokens: [...others, token] };
    const moved = { ...ctx, state: { ...ctx.state, board }, member: { ...ctx.member, token } };
    if (works(moved)) spots.push(cellOfCode(code));
    if (spots.length === count) break;
  }
  return spots;
}
