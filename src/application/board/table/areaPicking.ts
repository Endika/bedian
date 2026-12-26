import {
  type AreaMap,
  type AreaShape,
  type AreaTemplate,
  areaCells,
  cellOfCode,
} from '../../../domain/board/areaCells';
import type { Cell } from '../../../domain/board/edges';

export const needsAim = (shape: AreaShape): boolean => shape === 'cone' || shape === 'line';

export type AreaPlace = { center: Cell; aim: Cell | null };

export type AreaPicking = {
  shape: AreaShape;
  feet: number;
  stage: 'origin' | 'aim';
  origin: Cell;
  at: Cell;
};

export type AreaPickRequest = { shape: AreaShape; feet: number; origin: Cell; at: Cell };

const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** A cone or line starts at the aim step. */
export const startPicking = ({ shape, feet, origin, at }: AreaPickRequest): AreaPicking => ({
  shape,
  feet,
  stage: needsAim(shape) ? 'aim' : 'origin',
  origin,
  at,
});

/** Null while a cone or line aims at its origin or nowhere. */
export function templateOf(picking: AreaPicking): AreaTemplate | null {
  const { shape, feet, stage, origin, at } = picking;
  if (needsAim(shape)) {
    if (stage === 'origin' || sameCell(origin, at)) return null;
    return { shape, feet, x: origin.x, y: origin.y, aim: at };
  }
  return { shape, feet, x: at.x, y: at.y };
}

export const coveredCells = (picking: AreaPicking, map: AreaMap): Cell[] => {
  const template = templateOf(picking);
  return template === null ? [] : areaCells(template, map).map(cellOfCode);
};

export type Confirmation =
  { kind: 'next'; picking: AreaPicking } | { kind: 'same' } | { kind: 'done'; place: AreaPlace };

export function confirmPicking(picking: AreaPicking): Confirmation {
  const { shape, stage, origin, at } = picking;
  if (!needsAim(shape)) return { kind: 'done', place: { center: at, aim: null } };
  if (stage === 'origin')
    return { kind: 'next', picking: { ...picking, stage: 'aim', origin: at } };
  if (sameCell(origin, at)) return { kind: 'same' };
  return { kind: 'done', place: { center: origin, aim: at } };
}

export const backToOrigin = (picking: AreaPicking): AreaPicking => ({
  ...picking,
  stage: 'origin',
  at: picking.origin,
});
