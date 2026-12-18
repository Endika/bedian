// Generated from src/domain/board/plan/furnishRooms.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../edges.ts';
import { MAX_PROPS, type PlacedProp, type PropRotation } from '../GridMap.ts';
import { type PropDefinition, propById } from '../propCatalog.ts';
import { type Box, propCells, turnedSize } from '../props.ts';
import type { PlanProp, PlanRoom, PropPlace } from './RoomPlan.ts';

/** What of an entry of the plan did not fit in its room. */
export type Shortfall = { room: string; prop: string; wanted: number; placed: number };

export type Furnishing = { props: PlacedProp[]; shortfalls: Shortfall[] };

export type FurnishInput = {
  /** The rooms with their cells as the map has them. */
  rooms: readonly PlanRoom[];
  /** The cells on both sides of every door. */
  doorCells: readonly Cell[];
  props: readonly PlanProp[];
};

type Candidate = { box: Box; rotation: PropRotation };
type Point = { x: number; y: number };

const keyOf = (x: number, y: number): string => `${x},${y}`;
const STEPS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;

/** A repeatable stream of numbers in [0, 1) from a whole-number seed. */
function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The same whole number for the same text, to seed the choices of `furnishRooms`. */
export function seedOf(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

const cellsIn = (box: Box): Cell[] => {
  const cells: Cell[] = [];
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) cells.push({ x, y });
  }
  return cells;
};

const inRoom = (room: PlanRoom, { x, y }: Cell): boolean =>
  x >= room.x && y >= room.y && x < room.x + room.width && y < room.y + room.height;

const middleOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const apart = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** The cells that stay clear for the doors of a room: those beside each door and an L-shaped path to the nearest other door. */
function walkway(room: PlanRoom, doorCells: readonly Cell[]): Set<string> {
  const mine = doorCells.filter((cell) => inRoom(room, cell));
  const clear = new Set(mine.map(({ x, y }) => keyOf(x, y)));
  for (const from of mine) {
    const others = mine.filter((cell) => cell !== from);
    if (others.length === 0) continue;
    const to = others.reduce((best, cell) => (apart(cell, from) < apart(best, from) ? cell : best));
    const at = { x: from.x, y: from.y };
    while (at.x !== to.x) {
      at.x += Math.sign(to.x - at.x);
      clear.add(keyOf(at.x, at.y));
    }
    while (at.y !== to.y) {
      at.y += Math.sign(to.y - at.y);
      clear.add(keyOf(at.x, at.y));
    }
  }
  return clear;
}

/** Whether the cells of the room that nothing blocks are all one piece: no prop may shut a part of the room off. */
function oneFloor(room: PlanRoom, blocked: ReadonlySet<string>): boolean {
  const free = new Set<string>();
  for (let y = room.y; y < room.y + room.height; y++) {
    for (let x = room.x; x < room.x + room.width; x++) {
      if (!blocked.has(keyOf(x, y))) free.add(keyOf(x, y));
    }
  }
  const [first] = free;
  if (first === undefined) return false;
  const seen = new Set([first]);
  const queue = [first];
  for (const current of queue) {
    const [cx, cy] = current.split(',').map(Number) as [number, number];
    for (const { dx, dy } of STEPS) {
      const next = keyOf(cx + dx, cy + dy);
      if (free.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen.size === free.size;
}

/** Every place a prop could lie in the room, in every turn that makes a different footprint, the turn that runs along the longer side of the room first. */
function positions(definition: PropDefinition, room: PlanRoom): Candidate[] {
  const along: PropRotation =
    definition.width === definition.height ||
    room.width >= room.height === definition.width >= definition.height
      ? 0
      : 90;
  const turns: PropRotation[] = [along, along === 0 ? 90 : 0];
  const found: Candidate[] = [];
  const footprints = new Set<string>();
  for (const rotation of turns) {
    const size = turnedSize(definition, rotation);
    if (footprints.has(`${size.width}x${size.height}`)) continue;
    footprints.add(`${size.width}x${size.height}`);
    for (let y = room.y; y + size.height <= room.y + room.height; y++) {
      for (let x = room.x; x + size.width <= room.x + room.width; x++) {
        found.push({ box: { x, y, ...size }, rotation });
      }
    }
  }
  return found;
}

const against = (room: PlanRoom, box: Box) => ({
  top: box.y === room.y,
  bottom: box.y + box.height === room.y + room.height,
  left: box.x === room.x,
  right: box.x + box.width === room.x + room.width,
});

/** The candidates of an intention, best first. `mine` are the boxes already placed for the same entry. */
function ranked(
  place: PropPlace,
  all: readonly Candidate[],
  room: PlanRoom,
  doorCells: readonly Cell[],
  mine: readonly Box[],
  random: () => number,
): Candidate[] {
  const centre = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  const byScore = (score: (candidate: Candidate) => number, from: readonly Candidate[] = all) =>
    from
      .map((candidate) => ({ candidate, value: score(candidate) }))
      .sort((a, b) => a.value - b.value)
      .map(({ candidate }) => candidate);
  switch (place) {
    case 'center':
      return byScore((c) => apart(middleOf(c.box), centre) + (touching(c.box, mine) ? 100 : 0));
    case 'wall': {
      const along = all.filter(({ box }) => {
        const side = against(room, box);
        const vertical = side.left || side.right;
        const horizontal = side.top || side.bottom;
        return (horizontal && box.width >= box.height) || (vertical && box.height >= box.width);
      });
      return byScore((c) => -nearest(c.box, mine), along);
    }
    case 'corner':
      return byScore(
        () => random(),
        all.filter(({ box }) => {
          const side = against(room, box);
          return (side.left || side.right) && (side.top || side.bottom);
        }),
      );
    case 'row': {
      const lineOf = (box: Box) => (room.width >= room.height ? box.y : box.x);
      const last = mine.at(-1);
      const target = last ? lineOf(last) : room.width >= room.height ? centre.y : centre.x;
      return byScore((c) => Math.abs(lineOf(c.box) - target));
    }
    case 'door-side':
      return byScore((c) =>
        Math.min(
          ...doorCells.map((door) => apart(middleOf(c.box), { x: door.x + 0.5, y: door.y + 0.5 })),
        ),
      );
    default:
      return byScore(() => random());
  }
}

/** The distance from a box to the nearest of the others, or a large one when there are none. */
const nearest = (box: Box, others: readonly Box[]): number =>
  others.length === 0
    ? 1000
    : Math.min(...others.map((other) => apart(middleOf(box), middleOf(other))));

const touching = (box: Box, others: readonly Box[]): boolean =>
  others.some(
    (other) =>
      box.x <= other.x + other.width &&
      other.x <= box.x + box.width &&
      box.y <= other.y + other.height &&
      other.y <= box.y + box.height,
  );

/**
 * Chooses where each prop of the plan goes, never where the model said: the plan gives a room, a kind of prop, how many and an
 * intention, and the cells come from here. Nothing covers a door, the cells beside it or the straight way from it to the
 * nearest other door of its room, and a prop that blocks movement is left out if it would cut off a part of the room, or lie on
 * another prop. `seed` settles the ties, so a plan always gives the same map.
 */
export function furnishRooms(input: FurnishInput, seed: number, newId: () => string): Furnishing {
  const random = randomFrom(seed);
  const props: PlacedProp[] = [];
  const shortfalls: Shortfall[] = [];
  const taken = new Set<string>();
  for (const room of input.rooms) {
    const clear = walkway(room, input.doorCells);
    const blocked = new Set<string>();
    for (const entry of input.props.filter((each) => each.room === room.id)) {
      const definition = propById(entry.prop) as PropDefinition;
      const all = positions(definition, room);
      const mine: Box[] = [];
      while (mine.length < entry.count && props.length < MAX_PROPS) {
        const choice = ranked(entry.place, all, room, input.doorCells, mine, random).find(
          ({ box }) => {
            const cells = cellsIn(box).map(({ x, y }) => keyOf(x, y));
            if (cells.some((cell) => taken.has(cell))) return false;
            if (!definition.blocksMove) return true;
            return (
              cells.every((cell) => !clear.has(cell)) &&
              oneFloor(room, new Set([...blocked, ...cells]))
            );
          },
        );
        if (!choice) break;
        const placed: PlacedProp = {
          id: newId(),
          propId: definition.id,
          x: choice.box.x,
          y: choice.box.y,
          rotation: choice.rotation,
        };
        for (const { x, y } of propCells(placed)) {
          taken.add(keyOf(x, y));
          if (definition.blocksMove) blocked.add(keyOf(x, y));
        }
        mine.push(choice.box);
        props.push(placed);
      }
      if (mine.length < entry.count) {
        shortfalls.push({
          room: room.id,
          prop: entry.prop,
          wanted: entry.count,
          placed: mine.length,
        });
      }
    }
  }
  return { props, shortfalls };
}
