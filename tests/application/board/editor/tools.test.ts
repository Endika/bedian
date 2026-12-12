import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import {
  DEFAULT_SETTINGS,
  edgeOfTool,
  isEdgeTool,
  paintEdgeWith,
  paintTerrainWith,
  TOOL_LABELS,
  TOOL_ORDER,
} from '../../../../src/application/board/editor/tools';
import { NO_EDGE } from '../../../../src/domain/board/edges';

describe('tools', () => {
  test('every tool has a label and a place in the palette', () => {
    expect([...TOOL_ORDER].sort()).toEqual(Object.keys(TOOL_LABELS).sort());
  });

  test('edge tools lay their edge; the door ones take the door state', () => {
    const settings = { ...DEFAULT_SETTINGS, doorState: 'open' as const };
    expect(edgeOfTool({ ...settings, tool: 'wall' })).toEqual({ kind: 'wall' });
    expect(edgeOfTool({ ...settings, tool: 'window' })).toEqual({ kind: 'window' });
    expect(edgeOfTool({ ...settings, tool: 'door' })).toEqual({ kind: 'door', state: 'open' });
    expect(edgeOfTool({ ...settings, tool: 'secretDoor' })).toEqual({
      kind: 'secretDoor',
      state: 'open',
    });
    expect(edgeOfTool({ ...settings, tool: 'eraser' })).toBe(NO_EDGE);
  });

  test('only the terrain tool is not an edge tool', () => {
    expect(TOOL_ORDER.filter((tool) => !isEdgeTool(tool))).toEqual(['terrain']);
  });

  test('paintEdgeWith and paintTerrainWith apply the settings', () => {
    const map = blankMap(5, 5);
    const wall = paintEdgeWith(map, DEFAULT_SETTINGS, { axis: 'vertical', index: 3 });
    expect(wall.edges.vertical[3]).toEqual({ kind: 'wall' });
    const water = paintTerrainWith(
      map,
      { ...DEFAULT_SETTINGS, terrain: 'water', brush: 3 },
      { x: 2, y: 2 },
    );
    expect(water.terrain.filter((t) => t === 'water')).toHaveLength(9);
  });
});
