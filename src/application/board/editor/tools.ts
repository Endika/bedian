import { type EdgeAddress, NO_EDGE } from '../../../domain/board/edges';
import type { DoorState, Edge, GridMap, Terrain } from '../../../domain/board/GridMap';
import { type Brush, paintEdge, paintTerrain } from './EditorCommand';

export type ToolId = 'wall' | 'door' | 'window' | 'secretDoor' | 'eraser' | 'terrain';

export type ToolSettings = {
  tool: ToolId;
  doorState: DoorState;
  terrain: Terrain;
  brush: Brush;
};

export const DEFAULT_SETTINGS: ToolSettings = {
  tool: 'wall',
  doorState: 'closed',
  terrain: 'difficult',
  brush: 1,
};

export const TOOL_LABELS: Readonly<Record<ToolId, string>> = {
  wall: 'Muro',
  door: 'Puerta',
  window: 'Ventana',
  secretDoor: 'Puerta secreta',
  eraser: 'Goma',
  terrain: 'Terreno',
};

export const TOOL_ORDER: readonly ToolId[] = [
  'wall',
  'door',
  'window',
  'secretDoor',
  'eraser',
  'terrain',
];

export const DOOR_STATE_LABELS: Readonly<Record<DoorState, string>> = {
  closed: 'Cerrada',
  open: 'Abierta',
  locked: 'Con llave',
};

export const TERRAIN_LABELS: Readonly<Record<Terrain, string>> = {
  normal: 'Normal',
  difficult: 'Difícil',
  water: 'Agua',
  impassable: 'Intransitable',
};

export const isEdgeTool = (tool: ToolId): boolean => tool !== 'terrain';

/** The edge an edge tool lays down (nothing, for the eraser). */
export function edgeOfTool({ tool, doorState }: ToolSettings): Edge {
  switch (tool) {
    case 'wall':
      return { kind: 'wall' };
    case 'window':
      return { kind: 'window' };
    case 'door':
      return { kind: 'door', state: doorState };
    case 'secretDoor':
      return { kind: 'secretDoor', state: doorState };
    default:
      return NO_EDGE;
  }
}

export const paintEdgeWith = (map: GridMap, settings: ToolSettings, at: EdgeAddress): GridMap =>
  paintEdge(map, at, edgeOfTool(settings));

export const paintTerrainWith = (
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
): GridMap => paintTerrain(map, cell, settings.terrain, settings.brush);
