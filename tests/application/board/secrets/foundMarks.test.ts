import { expect, test } from 'vitest';
import { foundMarks } from '../../../../src/application/board/secrets/foundMarks';

test('what the tokens found is marked on its cells, with the sign on the middle one', () => {
  expect(
    foundMarks(
      {
        version: 1,
        viewer: 'party',
        view: 'found',
        zones: [{ id: 'a', kind: 'trap', cells: [6, 7, 11, 12] }],
      },
      5,
    ),
  ).toStrictEqual([
    {
      id: 'a',
      kind: 'trap',
      cells: [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { x: 1, y: 2 },
        { x: 2, y: 2 },
      ],
      anchor: { x: 1, y: 2 },
      sense: null,
    },
  ]);
});

test('the sense of the clue of a zone goes with its mark, and only that', () => {
  const marks = foundMarks(
    {
      version: 1,
      viewer: 'party',
      view: 'found',
      zones: [
        { id: 'a', kind: 'trap', cells: [1], clue: { text: 'Un siseo', sense: 'sound' } },
        { id: 'b', kind: 'secret', cells: [2], clue: { text: 'Un arañazo', sense: 'sight' } },
        { id: 'c', kind: 'secret', cells: [3] },
      ],
    },
    5,
  );
  expect(marks.map(({ sense }) => sense)).toStrictEqual(['sound', 'sight', null]);
  expect(JSON.stringify(marks)).not.toContain('siseo');
});

test('the master’s own view, or none, marks nothing', () => {
  expect(foundMarks(null, 5)).toStrictEqual([]);
  expect(
    foundMarks(
      {
        version: 1,
        viewer: 'gm',
        view: 'gm',
        zones: [{ id: 'a', kind: 'trap', name: 'x', dc: 1, skillId: null, cells: [1], marks: [] }],
      },
      5,
    ),
  ).toStrictEqual([]);
});
