import { expect, test } from 'vitest';
import { viewRequestFor } from '../../../../src/application/board/table/viewRequest';

test('the table asks for the view of the party, of the board it opens', () => {
  expect(viewRequestFor('b1')).toStrictEqual({ boardId: 'b1', viewer: 'party' });
});
