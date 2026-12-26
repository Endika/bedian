// Generated from src/domain/ambient/placeTown.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../board/edges.ts';
import { footprintCells } from '../board/footprint.ts';
import type { GridMap } from '../board/GridMap.ts';
import { openGroundOf } from '../board/openGround.ts';
import type { AmbientScript } from './AmbientScript.ts';
import { isTownspersonId, type Town, type Townsperson } from './Town.ts';

const STROLL_RADIUS = 4;

export const scriptOf = ({
  id,
  name,
  role,
  profile,
  moves,
  lines,
}: Townsperson): AmbientScript => ({
  id,
  name: role || name,
  description: profile,
  category: 'ciudad',
  size: 'medium',
  behaviour: moves === 'stay' ? { kind: 'idle' } : { kind: 'wander', radius: STROLL_RADIUS },
  lines: [...lines],
  reaction: 'greet',
});

export const hasTownsfolk = (tokens: readonly { ambientScript: string | null }[]): boolean =>
  tokens.some(({ ambientScript }) => isTownspersonId(ambientScript));

function circles({ people, talks }: Town): Townsperson[][] {
  const groups: Townsperson[][] = [];
  const left = new Set(people.map(({ id }) => id));
  for (const { id } of people) {
    if (!left.has(id)) continue;
    const circle = new Set([id]);
    for (const member of circle) {
      left.delete(member);
      for (const talk of talks) {
        if (!talk.some(({ who }) => who === member)) continue;
        for (const { who } of talk) circle.add(who);
      }
    }
    groups.push(people.filter((person) => circle.has(person.id)));
  }
  return groups;
}

const apart = (a: Cell, b: Cell): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * Those who talk to each other stand together, a cell apart while there is room. Who does not fit
 * is left out.
 */
export function placeTown(map: GridMap, town: Town): { person: Townsperson; at: Cell }[] {
  const ground = openGroundOf(map);
  const taken = map.tokens.flatMap(footprintCells);
  const open = Array.from({ length: map.width * map.height }, (_, index) => ({
    x: index % map.width,
    y: Math.floor(index / map.width),
  })).filter(({ x, y }) => ground(1, x, y) && !taken.some((cell) => cell.x === x && cell.y === y));
  const placed: { person: Townsperson; at: Cell }[] = [];
  const groups = circles(town);
  for (const [index, group] of groups.entries()) {
    const middle = open[Math.floor(((index + 0.5) * open.length) / groups.length)];
    for (const person of group) {
      const free = open
        .filter((cell) => placed.every(({ at }) => apart(at, cell) > 0))
        .sort((a, b) => apart(a, middle as Cell) - apart(b, middle as Cell));
      const at = free.find((cell) => placed.every((other) => apart(other.at, cell) > 1)) ?? free[0];
      if (at) placed.push({ person, at });
    }
  }
  return placed;
}
