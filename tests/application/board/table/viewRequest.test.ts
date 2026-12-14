import { expect, test } from 'vitest';
import { viewRequestFor } from '../../../../src/application/board/table/viewRequest';

test('the table asks for the view of the party, of the board it opens', () => {
  expect(viewRequestFor('b1')).toStrictEqual({ boardId: 'b1', viewer: 'party' });
});

test('and for another viewer when it is told which', () => {
  expect(viewRequestFor('b1', 'gm')).toStrictEqual({ boardId: 'b1', viewer: 'gm' });
});
