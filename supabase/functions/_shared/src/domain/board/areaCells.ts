// Generated from src/domain/board/areaCells.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from './edges.ts';
import { MAX_SIDE } from './GridMap.ts';
import { gridLine } from './gridLine.ts';

export const AREA_SHAPES = ['sphere', 'cone', 'line', 'cube'] as const;
export type AreaShape = (typeof AREA_SHAPES)[number];

/** In feet. Keeps the cells of one area within what a line of the record can hold. */
export const MAX_AREA_FEET = 60;

/**
 * A sphere and a cube are centred on (`x`, `y`); a cone and a line start there and run towards
 * `aim`, another cell.
 */
export type AreaTemplate = {
  shape: AreaShape;
  x: number;
  y: number;
  feet: number;
  aim?: Cell;
};

export type AreaMap = { width: number; height: number; cellFeet: number };

export const cellCode = ({ x, y }: Cell): number => y * MAX_SIDE + x;

export const cellOfCode = (code: number): Cell => ({
  x: code % MAX_SIDE,
  y: Math.floor(code / MAX_SIDE),
});

const spanOf = (distance: number): number[] =>
  Array.from({ length: 2 * distance + 1 }, (_, index) => index - distance);

function sphere({ x, y }: AreaTemplate, radius: number): Cell[] {
  const span = spanOf(Math.floor(radius));
  return span.flatMap((dy) =>
    span
      .filter((dx) => dx * dx + dy * dy <= radius * radius)
      .map((dx) => ({ x: x + dx, y: y + dy })),
  );
}

function cube({ x, y }: AreaTemplate, side: number): Cell[] {
  const before = Math.floor((side - 1) / 2);
  return Array.from({ length: side * side }, (_, index) => ({
    x: x - before + (index % side),
    y: y - before + Math.floor(index / side),
  }));
}

/**
 * SRD cone, as wide at its end as it is long: a cell is in when its angle to the axis is at most
 * that of a half width. Its length counts a diagonal step as a straight one, as the distances of the board do.
 */
function cone({ x, y, aim }: AreaTemplate, length: number): Cell[] {
  const { x: ax, y: ay } = aim as Cell;
  const toward = { x: ax - x, y: ay - y };
  const axis = toward.x * toward.x + toward.y * toward.y;
  const span = spanOf(length);
  return span.flatMap((dy) =>
    span
      .filter((dx) => {
        const reach = dx * dx + dy * dy;
        const along = dx * toward.x + dy * toward.y;
        return along >= 0 && 5 * along * along >= 4 * axis * reach;
      })
      .map((dx) => ({ x: x + dx, y: y + dy })),
  );
}

/** Its length counts a diagonal step as a straight one, as the distances of the board do. */
function line({ x, y, aim }: AreaTemplate, length: number): Cell[] {
  const { x: ax, y: ay } = aim as Cell;
  const run = Math.max(Math.abs(ax - x), Math.abs(ay - y));
  const end = {
    x: x + Math.round(((ax - x) / run) * length),
    y: y + Math.round(((ay - y) / run) * length),
  };
  return gridLine({ x, y }, end);
}

const inside = ({ x, y }: Cell, map: AreaMap): boolean =>
  x >= 0 && y >= 0 && x < map.width && y < map.height;

/** Only cells inside the map; the reach is measured from the centre of the origin cell. */
export function areaCells(template: AreaTemplate, map: AreaMap): number[] {
  const reach = template.feet / map.cellFeet;
  const cells = {
    sphere: () => sphere(template, reach),
    cube: () => cube(template, Math.max(1, Math.round(reach))),
    cone: () => cone(template, Math.round(reach)),
    line: () => line(template, Math.round(reach)),
  }[template.shape]();
  return cells.filter((cell) => inside(cell, map)).map(cellCode);
}
