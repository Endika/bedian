import { counted } from '../shared/plural';
import { quote } from './promptText';
import type { SceneView } from './SceneView';

/** The heading says when others are left out. */
export const MAX_SCENE_FOUND = 20;

/** Clue words are quoted: a person wrote them. */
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
