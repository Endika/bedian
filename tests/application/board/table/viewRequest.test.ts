import { expect, test } from 'vitest';
import { viewRequestFor } from '../../../../src/application/board/table/viewRequest';

test('and for another viewer when it is told which', () => {
  expect(viewRequestFor('b1', 'gm')).toStrictEqual({ boardId: 'b1', viewer: 'gm' });
});
