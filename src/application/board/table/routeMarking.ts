import { MAX_ROUTE_POINTS } from '../../../domain/ambient/patrolRoute';
import type { BoardToken } from '../../../domain/board/BoardToken';
import type { Cell } from '../../../domain/board/edges';
import type { MenuEntry } from './tokenMenu';

export type Marking = { kind: 'added'; route: Cell[] } | { kind: 'full' } | { kind: 'same' };

/** At most `MAX_ROUTE_POINTS`. */
export function markPoint(route: readonly Cell[], cell: Cell): Marking {
  if (route.length >= MAX_ROUTE_POINTS) return { kind: 'full' };
  const last = route.at(-1);
  if (last !== undefined && last.x === cell.x && last.y === cell.y) return { kind: 'same' };
  return { kind: 'added', route: [...route, { x: cell.x, y: cell.y }] };
}

export const withoutLast = (route: readonly Cell[]): Cell[] => route.slice(0, -1);

export const routeEntry: MenuEntry = {
  id: 'route',
  label: 'Marcar ruta',
  command: { kind: 'route' },
};

/** Only when the token's script patrols. */
export function withRouteEntry(
  entries: readonly MenuEntry[],
  token: BoardToken,
  patrols: ReadonlySet<string | null>,
): MenuEntry[] {
  if (!patrols.has(token.ambientScript)) return [...entries];
  return entries.flatMap((entry) => (entry.id === 'rename' ? [entry, routeEntry] : [entry]));
}
