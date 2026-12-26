import type { EdgeAddress } from '../../../domain/board/edges';
import { type Layout, type Point, snapToEdge, snapTolerance } from './snapToEdge';
import { isEdgeTool, type ToolId } from './tools';

export type Segment = { x1: number; y1: number; x2: number; y2: number };

export function edgeSegment(address: EdgeAddress, width: number): Segment {
  if (address.axis === 'horizontal') {
    const x = address.index % width;
    const y = (address.index - x) / width;
    return { x1: x, y1: y, x2: x + 1, y2: y };
  }
  const x = address.index % (width + 1);
  const y = (address.index - x) / (width + 1);
  return { x1: x, y1: y, x2: x, y2: y + 1 };
}

/** Null with any other tool or away from the lines. */
export function hoverEdge(tool: ToolId, point: Point, layout: Layout): EdgeAddress | null {
  return isEdgeTool(tool) ? snapToEdge(point, layout, snapTolerance(layout.cellPx)) : null;
}

export type RunPreview = { segments: Segment[]; nodes: Point[] };

/** Nodes are points touched by a single edge of the run. An edge taken twice counts once. */
export function runPreview(run: readonly EdgeAddress[], width: number): RunPreview {
  const unique = new Map(run.map((address) => [`${address.axis}:${address.index}`, address]));
  const segments = [...unique.values()].map((address) => edgeSegment(address, width));
  const count = new Map<string, { point: Point; shared: boolean }>();
  for (const { x1, y1, x2, y2 } of segments) {
    for (const point of [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ]) {
      const key = `${point.x},${point.y}`;
      const seen = count.get(key);
      if (seen) seen.shared = true;
      else count.set(key, { point, shared: false });
    }
  }
  const nodes = [...count.values()].filter((seen) => !seen.shared).map((seen) => seen.point);
  return { segments, nodes };
}
