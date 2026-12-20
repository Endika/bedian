import { MAX_ROUTE_POINTS } from '../../../domain/ambient/patrolRoute';
import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { MenuEntry } from './tokenMenu';

/** What marking a point does to the route being drawn: it grows, or it is not taken and says why. */
export type Marking = { kind: 'added'; route: Cell[] } | { kind: 'full' } | { kind: 'same' };

/** Adds a point to the route: the last one is not marked twice in a row, and a route has no more than `MAX_ROUTE_POINTS`. */
export function markPoint(route: readonly Cell[], cell: Cell): Marking {
  if (route.length >= MAX_ROUTE_POINTS) return { kind: 'full' };
  const last = route.at(-1);
  if (last !== undefined && last.x === cell.x && last.y === cell.y) return { kind: 'same' };
  return { kind: 'added', route: [...route, { x: cell.x, y: cell.y }] };
}

/** The route without its last point. */
export const withoutLast = (route: readonly Cell[]): Cell[] => route.slice(0, -1);

/** The entry that starts marking the route of a token, which the menu shows next to the name. */
export const routeEntry: MenuEntry = {
  id: 'route',
  label: 'Marcar ruta',
  command: { kind: 'route' },
};

/**
 * The entries of the menu of a token with the one that marks its route, after the one that renames it, when the
 * script of the token patrols. Any other menu is as it was.
 */
export function withRouteEntry(
  entries: readonly MenuEntry[],
  token: BoardToken,
  patrols: ReadonlySet<string>,
): MenuEntry[] {
  if (token.ambientScript === null || !patrols.has(token.ambientScript)) return [...entries];
  return entries.flatMap((entry) => (entry.id === 'rename' ? [entry, routeEntry] : [entry]));
}
