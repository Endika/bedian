// Generated from src/application/ai/renderFound.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { counted } from '../shared/plural.ts';
import { quote } from './promptText.ts';
import type { SceneView } from './SceneView.ts';

/** The most that the scene tells of what the party found: the heading says when others are left out. */
export const MAX_SCENE_FOUND = 20;

/**
 * What the characters found of what the map hides: each zone with its id, what it is, where it begins and how many cells it
 * covers, who found it and the words of its clue. The words are quoted, as they were written by a person.
 */
export function renderFound(scene: SceneView): string[] {
  const found = scene.found ?? [];
  if (found.length === 0) return [];
  const shown = found.slice(0, MAX_SCENE_FOUND);
  const left = found.length > shown.length ? `, the first ${shown.length} of ${found.length}` : '';
  return [
    `Found by the party (zone id, what it is, its first cell and how many it covers, who found it, the words of its clue${left}):`,
    ...shown.map(({ id, kind, cells, clue, by }) => {
      const first = cells[0] as number;
      const finders =
        by.length > 0
          ? `, found by ${by.map(quote).join(', ')}`
          : ', went off in front of everybody';
      const words = clue ? `: ${quote(clue.text)} (${clue.sense})` : '';
      return `- ${id} ${kind} at ${first % scene.mapWidth},${Math.floor(first / scene.mapWidth)}, ${counted(cells.length, 'cell', 'cells')}${finders}${words}`;
    }),
  ];
}
