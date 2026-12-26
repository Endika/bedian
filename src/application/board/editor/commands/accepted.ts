import { assertGridMap } from '../../../../domain/board/assertGridMap';
import type { GridMap } from '../../../../domain/board/GridMap';

/** `from` when the board rules reject `next`. */
export function accepted(next: GridMap, from: GridMap): GridMap {
  try {
    assertGridMap(next);
    return next;
  } catch {
    return from;
  }
}

export const unchanged = <T extends object>(current: T, patch: Partial<T>): boolean =>
  (Object.keys(patch) as (keyof T)[]).every((key) => patch[key] === current[key]);
