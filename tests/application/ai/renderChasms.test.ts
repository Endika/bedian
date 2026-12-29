import { expect, test } from 'vitest';
import { describeChasms, MAX_CHASM_ROWS } from '../../../src/application/ai/renderChasms';
import { setFloor } from '../../../src/application/board/editor/floor';
import { openMap } from '../../domain/board/moveFixtures';

const all = () => true;
const rowsOf = (text: string) => text.split('\n').slice(1);

test('is nothing with no chasm, or with one that nobody has seen', () => {
  expect(describeChasms(setFloor(openMap(6, 6), [8], 'lava'), [{ x: 0, y: 0 }], all)).toBe('');
  const map = setFloor(openMap(6, 6), [8], 'chasm');
  expect(describeChasms(map, [{ x: 0, y: 0 }], () => false)).toBe('');
});

test('tells its depth and its cells by row, but only those known', () => {
  const map = setFloor(openMap(6, 6), [6, 8, 9, 11, 14], 'chasm');
  const text = describeChasms(map, [{ x: 0, y: 0 }], (index) => index !== 11);
  expect(text).toContain('A chasm 30 feet deep');
  expect(rowsOf(text)).toStrictEqual(['1: 0,2-3', '2: 2']);
});

test('keeps the rows nearest to anyone in the party', () => {
  const height = MAX_CHASM_ROWS + 4;
  const cells = Array.from({ length: height }, (_, y) => y * 2);
  const map = setFloor(openMap(2, height), cells, 'chasm');
  const party = [
    { x: 1, y: height - 1 },
    { x: 1, y: height - 2 },
  ];
  const rows = rowsOf(describeChasms(map, party, all));
  expect(rows).toHaveLength(MAX_CHASM_ROWS);
  expect(rows.slice(0, 3)).toStrictEqual([
    `${height - 2}: 0`,
    `${height - 1}: 0`,
    `${height - 3}: 0`,
  ]);
  expect(rows).not.toContain('3: 0');

  const apart = rowsOf(
    describeChasms(
      map,
      [
        { x: 1, y: 0 },
        { x: 1, y: height - 1 },
      ],
      all,
    ),
  );
  expect(apart).toContain('0: 0');
  expect(apart).toContain(`${height - 1}: 0`);
  expect(apart).not.toContain(`${height / 2}: 0`);
});
