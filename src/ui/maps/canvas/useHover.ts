import { useState } from 'preact/hooks';
import { hoverEdge } from '../../../application/board/editor/edgePreview';
import type { Point } from '../../../application/board/editor/snapToEdge';
import type { ToolId } from '../../../application/board/editor/tools';
import type { Cell, EdgeAddress } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import { cellAt, zoneAt } from './cellAt';

/** What the pointer of the editor is over while it draws nothing. */
export function useHover(map: GridMap, tool: ToolId, cellPx: number) {
  const [edge, setEdge] = useState<EdgeAddress | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [cell, setCell] = useState<Cell | null>(null);
  return {
    edge,
    zone,
    cell,
    /** Points are in map pixels. */
    over(at: Point) {
      setEdge(hoverEdge(tool, at, { ...map, cellPx }));
      setZone(zoneAt(map, at, cellPx));
      setCell(cellAt(map, at, cellPx));
    },
    /** A press hides what it is about to change; the zone under it stays marked. */
    press() {
      setEdge(null);
      setCell(null);
    },
    leave() {
      setEdge(null);
      setZone(null);
      setCell(null);
    },
  };
}

export type Hover = ReturnType<typeof useHover>;
