import { describe, expect, test } from 'vitest';
import {
  markPoint,
  routeEntry,
  withoutLast,
  withRouteEntry,
} from '../../../../src/application/board/table/routeMarking';
import { sheetEntry } from '../../../../src/application/board/table/tokenMenu';
import { MAX_ROUTE_POINTS } from '../../../../src/domain/ambient/patrolRoute';
import { boardToken } from '../../../server/board/boardFixtures';

const cells = (count: number) => Array.from({ length: count }, (_, index) => ({ x: index, y: 0 }));

describe('marking a point', () => {
  test('adds it at the end of the route, as a copy of the cell', () => {
    const route = cells(2);
    expect(markPoint(route, { x: 4, y: 5, junk: 1 } as never)).toStrictEqual({
      kind: 'added',
      route: [...cells(2), { x: 4, y: 5 }],
    });
    expect(route).toHaveLength(2);
  });

  test('starts a route', () => {
    expect(markPoint([], { x: 0, y: 0 })).toStrictEqual({ kind: 'added', route: [{ x: 0, y: 0 }] });
  });

  test('does not mark the last point again, but marks one it passed before', () => {
    expect(markPoint(cells(3), { x: 2, y: 0 })).toStrictEqual({ kind: 'same' });
    expect(markPoint(cells(3), { x: 1, y: 0 })).toMatchObject({ kind: 'added' });
    expect(markPoint(cells(3), { x: 2, y: 1 })).toMatchObject({ kind: 'added' });
    expect(markPoint(cells(3), { x: 3, y: 0 })).toMatchObject({ kind: 'added' });
  });

  test('takes no more than the most a route has', () => {
    expect(markPoint(cells(MAX_ROUTE_POINTS), { x: 30, y: 30 })).toStrictEqual({ kind: 'full' });
    expect(markPoint(cells(MAX_ROUTE_POINTS - 1), { x: 30, y: 30 })).toMatchObject({
      kind: 'added',
    });
  });

  test('a full route says it is full even for its last point', () => {
    expect(markPoint(cells(MAX_ROUTE_POINTS), { x: MAX_ROUTE_POINTS - 1, y: 0 })).toStrictEqual({
      kind: 'full',
    });
  });
});

describe('taking the last point away', () => {
  test('leaves the others in order and does not touch the route it was given', () => {
    const route = cells(3);
    expect(withoutLast(route)).toStrictEqual(cells(2));
    expect(route).toHaveLength(3);
  });

  test('a route of none stays so', () => {
    expect(withoutLast([])).toStrictEqual([]);
  });
});

describe('the entry of the route in the menu of a token', () => {
  const entries = [
    sheetEntry,
    { id: 'rename', label: 'Renombrar', command: { kind: 'sheet' as const } },
    { id: 'remove', label: 'Quitar', command: { kind: 'sheet' as const } },
  ];
  const guard = boardToken({ side: 'ambient', ambientScript: 'guardia' });

  test('it asks for the route, and says so', () => {
    expect(routeEntry).toStrictEqual({
      id: 'route',
      label: 'Marcar ruta',
      command: { kind: 'route' },
    });
  });

  test('a token that patrols has it right after the one that renames it', () => {
    expect(withRouteEntry(entries, guard, new Set(['guardia'])).map(({ id }) => id)).toStrictEqual([
      'sheet',
      'rename',
      'route',
      'remove',
    ]);
  });

  test.each([
    ['a script that does not patrol', boardToken({ ambientScript: 'vecina' })],
    ['no script', boardToken({ ambientScript: null })],
  ])('a token with %s has the menu it had', (_, token) => {
    expect(withRouteEntry(entries, token, new Set(['guardia']))).toStrictEqual(entries);
  });

  test('a menu with nothing to rename has none to add the route to', () => {
    expect(withRouteEntry([sheetEntry], guard, new Set(['guardia']))).toStrictEqual([sheetEntry]);
  });

  test('is a copy, not the list it was given', () => {
    const result = withRouteEntry(entries, boardToken({ ambientScript: null }), new Set());
    expect(result).not.toBe(entries);
  });
});
