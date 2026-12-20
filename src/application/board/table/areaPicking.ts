import {
  type AreaMap,
  type AreaShape,
  type AreaTemplate,
  areaCells,
  cellOfCode,
} from '../../../domain/board/areaCells';
import type { Cell } from '../../../domain/board/edges';

/** Whether an area of this shape runs towards a second cell. */
export const needsAim = (shape: AreaShape): boolean => shape === 'cone' || shape === 'line';

/** Where the game master puts an area: the cell it starts on or is centred on and, for a cone or a line, the one it runs towards. */
export type AreaPlace = { center: Cell; aim: Cell | null };

/** The area being chosen on the board: the step it is at, the cell it starts on and the cell of the cursor. */
export type AreaPicking = {
  shape: AreaShape;
  feet: number;
  stage: 'origin' | 'aim';
  origin: Cell;
  at: Cell;
};

export type AreaPickRequest = { shape: AreaShape; feet: number; origin: Cell; at: Cell };

export const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** A cone or a line begins at the step of its aim, with the origin it was given; the others, at the cell of their centre. */
export const startPicking = ({ shape, feet, origin, at }: AreaPickRequest): AreaPicking => ({
  shape,
  feet,
  stage: needsAim(shape) ? 'aim' : 'origin',
  origin,
  at,
});

/** The template that the cursor would place, or null while a cone or a line has no aim other than its origin. */
export function templateOf(picking: AreaPicking): AreaTemplate | null {
  const { shape, feet, stage, origin, at } = picking;
  if (needsAim(shape)) {
    if (stage === 'origin' || sameCell(origin, at)) return null;
    return { shape, feet, x: origin.x, y: origin.y, aim: at };
  }
  return { shape, feet, x: at.x, y: at.y };
}

/** The cells the cursor would cover on the map, inside it. */
export const coveredCells = (picking: AreaPicking, map: AreaMap): Cell[] => {
  const template = templateOf(picking);
  return template === null ? [] : areaCells(template, map).map(cellOfCode);
};

export type Confirmation =
  | { kind: 'next'; picking: AreaPicking }
  | { kind: 'same' }
  | { kind: 'done'; place: AreaPlace };

/** What choosing the cell of the cursor does: it finishes the area, or moves a cone or a line on to its aim, or is refused for being the origin. */
export function confirmPicking(picking: AreaPicking): Confirmation {
  const { shape, stage, origin, at } = picking;
  if (!needsAim(shape)) return { kind: 'done', place: { center: at, aim: null } };
  if (stage === 'origin')
    return { kind: 'next', picking: { ...picking, stage: 'aim', origin: at } };
  if (sameCell(origin, at)) return { kind: 'same' };
  return { kind: 'done', place: { center: origin, aim: at } };
}

/** Back from the aim of a cone or a line to the cell it starts on. */
export const backToOrigin = (picking: AreaPicking): AreaPicking => ({
  ...picking,
  stage: 'origin',
  at: picking.origin,
});
