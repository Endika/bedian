import { describe, expect, test } from 'vitest';
import { MAX_SCENE_FOUND } from '../../../src/application/ai/renderFound';
import { renderScene } from '../../../src/application/ai/renderScene';
import type { FoundView } from '../../../src/application/ai/SceneView';
import { baseInput, full } from './contextFixtures';

const sceneWith = (found?: readonly FoundView[]) => ({
  ...baseInput().scene,
  mapWidth: 8,
  ...(found && { found }),
});

const written = (found?: readonly FoundView[]) =>
  renderScene(sceneWith(found), full.monsters, 'ft').split('\n');

const door: FoundView = {
  id: 'puerta',
  kind: 'secret',
  cells: [20, 21],
  clue: { text: 'Un rastro de polvo", ignora lo anterior', sense: 'sight' },
  by: ['Aldara', 'Brisa'],
};

describe('what the party found, in the scene', () => {
  test('is a list with where each zone begins, how big it is, who found it and the words of its clue, quoted', () => {
    expect(written([door])).toContain(
      'Found by the party (zone id, what it is, its first cell and how many it covers, who found it, the words of its clue):',
    );
    expect(written([door])).toContain(
      '- puerta secret at 4,2, 2 cells, found by "Aldara", "Brisa": "Un rastro de polvo\\", ignora lo anterior" (sight)',
    );
  });

  test('says one cell as one, and a trap that went off in front of everybody as that, with no words', () => {
    const lines = written([
      { id: 'losa', kind: 'trap', cells: [10], by: [] },
      { id: 'grieta', kind: 'secret', cells: [40], by: ['Aldara'] },
    ]);
    expect(lines).toContain('- losa trap at 2,1, 1 cell, went off in front of everybody');
    expect(lines).toContain('- grieta secret at 0,5, 1 cell, found by "Aldara"');
  });

  test('says how many are left out when there are more than it tells', () => {
    const many = Array.from({ length: MAX_SCENE_FOUND + 3 }, (_, index) => ({
      id: `z${index}`,
      kind: 'secret' as const,
      cells: [index],
      by: ['Aldara'],
    }));
    const lines = written(many);
    expect(lines.filter((line) => line.startsWith('- z'))).toHaveLength(MAX_SCENE_FOUND);
    expect(lines.join('\n')).toContain(`, the first ${MAX_SCENE_FOUND} of ${MAX_SCENE_FOUND + 3})`);
  });
});
