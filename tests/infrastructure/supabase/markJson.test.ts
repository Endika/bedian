import { expect, test } from 'vitest';
import { toMarkJson } from '../../../src/infrastructure/supabase/markJson';

test('a mark is written under the names of the database, with the place of a creature that hides and without one for a zone', () => {
  expect(toMarkJson({ zoneId: 'losa', score: 12, dc: 15 })).toStrictEqual({
    zone_id: 'losa',
    score: 12,
    dc: 15,
  });
  expect(toMarkJson({ zoneId: 'lobo', score: 12, dc: 10, cells: [3, 4] })).toStrictEqual({
    zone_id: 'lobo',
    score: 12,
    dc: 10,
    cells: [3, 4],
  });
});
