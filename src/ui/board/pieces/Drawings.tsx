import type { View } from '../../../application/board/editor/viewport';
import type { Cell } from '../../../domain/board/edges';
import { footprint, place } from './geometry';

/** The route being marked for a patrol. */
export type RouteMarks = { points: readonly Cell[]; at: Cell; size: number };

/** The area being placed for a saving throw. */
export type AreaMarks = { cells: readonly Cell[]; at: Cell; origin: Cell | null };

/** The points of a route in the order the patrol walks them, joined by a line, and the cell the cursor is on. */
export function RouteDrawing({ view, route }: { view: View; route: RouteMarks }) {
  const centres = route.points.map((cell) =>
    place(view, cell.x + route.size / 2, cell.y + route.size / 2),
  );
  const radius = Math.max(8, Math.min(view.cellPx * 0.3, 14));
  return (
    <g class="piece-route">
      {centres.length > 1 ? (
        <polyline
          class="piece-route-line"
          points={centres.map(({ x, y }) => `${x},${y}`).join(' ')}
        />
      ) : null}
      <rect class="piece-route-cursor" {...footprint(view, route.at, route.size)} />
      {centres.map(({ x, y }, index) => (
        <g
          // A route may pass a cell twice, so only its order tells its points apart.
          key={index}
          class="piece-route-point"
          transform={`translate(${x}, ${y})`}
        >
          <circle r={radius} />
          <text y={radius * 0.1}>{index + 1}</text>
        </g>
      ))}
    </g>
  );
}

/** The cells that an area would cover, the one it starts on when it has an aim, and the cell the cursor is on. */
export function AreaDrawing({ view, area }: { view: View; area: AreaMarks }) {
  return (
    <g class="piece-area">
      {area.cells.map((cell) => (
        <rect key={`${cell.x},${cell.y}`} class="piece-area-cell" {...footprint(view, cell, 1)} />
      ))}
      {area.origin === null ? null : (
        <rect class="piece-area-origin" {...footprint(view, area.origin, 1)} />
      )}
      <rect class="piece-route-cursor" {...footprint(view, area.at, 1)} />
    </g>
  );
}
