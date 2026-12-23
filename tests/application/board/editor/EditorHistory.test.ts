import { describe, expect, test } from 'vitest';
import { blankMap } from '../../../../src/application/board/editor/blankMap';
import { resizeMap, toggleFog } from '../../../../src/application/board/editor/commands/map';
import { paintEdge, paintTerrain } from '../../../../src/application/board/editor/commands/paint';
import {
  canRedo,
  canUndo,
  commit,
  HISTORY_LIMIT,
  redo,
  startHistory,
  undo,
} from '../../../../src/application/board/editor/EditorHistory';
import type { GridMap } from '../../../../src/domain/board/GridMap';
import { seededRng } from '../../../../src/domain/shared/seededRng';

/** Distinct maps: each one has its own water cell. */
const maps = (count: number): GridMap[] =>
  Array.from({ length: count }, (_, n) =>
    paintTerrain(blankMap(5, 5), { x: n % 5, y: Math.floor(n / 5) % 5 }, 'water', 1),
  );

describe('EditorHistory', () => {
  const [a, b, c] = maps(3) as [GridMap, GridMap, GridMap];

  test('starts with nothing to undo or redo', () => {
    const history = startHistory(a);
    expect(history.present).toBe(a);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
  });

  test('commit moves the present to the past', () => {
    const history = commit(startHistory(a), b);
    expect(history.present).toBe(b);
    expect(history.past).toEqual([a]);
    expect(history.future).toEqual([]);
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(false);
  });

  test('committing the same map changes nothing', () => {
    const history = commit(startHistory(a), b);
    expect(commit(history, b)).toBe(history);
  });

  test('undo and redo walk the steps', () => {
    const history = commit(commit(startHistory(a), b), c);
    const back = undo(history);
    expect(back.present).toBe(b);
    expect(back.future).toEqual([c]);
    expect(canRedo(back)).toBe(true);
    const twice = undo(back);
    expect(twice.present).toBe(a);
    expect(canUndo(twice)).toBe(false);
    const forward = redo(twice);
    expect(forward.present).toBe(b);
    expect(forward.past).toEqual([a]);
    expect(forward.future).toEqual([c]);
    expect(redo(forward).present).toBe(c);
  });

  test('undo and redo at the ends return the same history', () => {
    const start = startHistory(a);
    expect(undo(start)).toBe(start);
    expect(redo(start)).toBe(start);
  });

  test('a new command after an undo drops the redo stack', () => {
    const undone = undo(commit(commit(startHistory(a), b), c));
    const next = commit(undone, a);
    expect(next.future).toEqual([]);
    expect(canRedo(next)).toBe(false);
    expect(next.past).toEqual([a, b]);
  });

  test('keeps at most 200 steps, dropping the oldest', () => {
    const all = maps(HISTORY_LIMIT + 5);
    let history = startHistory(all[0] as GridMap);
    for (const map of all.slice(1)) history = commit(history, map);
    expect(HISTORY_LIMIT).toBe(200);
    expect(history.past).toHaveLength(200);
    expect(history.past[0]).toBe(all[4]);
    expect(history.present).toBe(all.at(-1));
  });

  test('exactly 200 steps are all kept', () => {
    const all = maps(201);
    let history = startHistory(all[0] as GridMap);
    for (const map of all.slice(1)) history = commit(history, map);
    expect(history.past).toHaveLength(200);
    expect(history.past[0]).toBe(all[0]);
  });

  test('undoing N times and redoing N times gives back the same map', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = seededRng(seed);
      let map = blankMap(rng.nextInt(5, 20), rng.nextInt(5, 20));
      let history = startHistory(map);
      const steps = rng.nextInt(1, 40);
      for (let step = 0; step < steps; step++) {
        const x = rng.nextInt(0, map.width - 1);
        const y = rng.nextInt(0, map.height - 1);
        const pick = rng.nextInt(0, 3);
        if (pick === 0)
          map = paintEdge(
            map,
            { axis: 'vertical', index: y * (map.width + 1) + x },
            { kind: 'wall' },
          );
        else if (pick === 1) map = paintTerrain(map, { x, y }, 'water', 3);
        else if (pick === 2) map = toggleFog(map);
        else map = resizeMap(map, rng.nextInt(5, 25), rng.nextInt(5, 25));
        history = commit(history, map);
      }
      const final = history.present;
      let walked = history;
      let undone = 0;
      while (canUndo(walked)) {
        walked = undo(walked);
        undone++;
      }
      expect(walked.present).toBe(history.past[0]);
      for (let n = 0; n < undone; n++) walked = redo(walked);
      expect(walked.present).toBe(final);
      expect(walked).toEqual(history);
    }
  });
});
