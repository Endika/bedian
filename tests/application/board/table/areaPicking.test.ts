import { describe, expect, test } from 'vitest';
import {
  type AreaPicking,
  backToOrigin,
  confirmPicking,
  coveredCells,
  needsAim,
  sameCell,
  startPicking,
  templateOf,
} from '../../../../src/application/board/table/areaPicking';
import { cellCode } from '../../../../src/domain/board/areaCells';

const map = { width: 10, height: 8, cellFeet: 5 };
const picking = (changes: Partial<AreaPicking> = {}): AreaPicking => ({
  shape: 'sphere',
  feet: 10,
  stage: 'origin',
  origin: { x: 1, y: 1 },
  at: { x: 3, y: 3 },
  ...changes,
});

describe('which shapes run towards a cell', () => {
  test.each([
    ['cone', true],
    ['line', true],
    ['sphere', false],
    ['cube', false],
  ] as const)('%s', (shape, aimed) => {
    expect(needsAim(shape)).toBe(aimed);
  });
});

test('two cells are the same only when both coordinates are', () => {
  expect(sameCell({ x: 1, y: 2 }, { x: 1, y: 2 })).toBe(true);
  expect(sameCell({ x: 1, y: 2 }, { x: 2, y: 2 })).toBe(false);
  expect(sameCell({ x: 1, y: 2 }, { x: 1, y: 3 })).toBe(false);
});

describe('starting', () => {
  test('a sphere and a cube start at the cell of their centre', () => {
    for (const shape of ['sphere', 'cube'] as const) {
      expect(
        startPicking({ shape, feet: 20, origin: { x: 1, y: 1 }, at: { x: 2, y: 2 } }),
      ).toStrictEqual({
        shape,
        feet: 20,
        stage: 'origin',
        origin: { x: 1, y: 1 },
        at: { x: 2, y: 2 },
      });
    }
  });

  test('a cone and a line start at their aim, from the origin given', () => {
    for (const shape of ['cone', 'line'] as const) {
      expect(
        startPicking({ shape, feet: 20, origin: { x: 1, y: 1 }, at: { x: 2, y: 2 } }).stage,
      ).toBe('aim');
    }
  });
});

describe('what the cursor would place', () => {
  test('a sphere and a cube are centred on the cursor', () => {
    expect(templateOf(picking())).toStrictEqual({ shape: 'sphere', feet: 10, x: 3, y: 3 });
    expect(templateOf(picking({ shape: 'cube' }))).toStrictEqual({
      shape: 'cube',
      feet: 10,
      x: 3,
      y: 3,
    });
  });

  test('a cone and a line run from the origin to the cursor', () => {
    expect(templateOf(picking({ shape: 'cone', stage: 'aim' }))).toStrictEqual({
      shape: 'cone',
      feet: 10,
      x: 1,
      y: 1,
      aim: { x: 3, y: 3 },
    });
    expect(templateOf(picking({ shape: 'line', stage: 'aim' }))).toMatchObject({ shape: 'line' });
  });

  test('a cone and a line place nothing while the origin is chosen or the cursor is on it', () => {
    expect(templateOf(picking({ shape: 'cone', stage: 'origin' }))).toBeNull();
    expect(templateOf(picking({ shape: 'line', stage: 'origin' }))).toBeNull();
    expect(templateOf(picking({ shape: 'cone', stage: 'aim', at: { x: 1, y: 1 } }))).toBeNull();
    expect(templateOf(picking({ shape: 'cone', stage: 'aim', at: { x: 1, y: 2 } }))).not.toBeNull();
    expect(templateOf(picking({ shape: 'cone', stage: 'aim', at: { x: 2, y: 1 } }))).not.toBeNull();
  });
});

describe('the cells it covers', () => {
  test('are those of areaCells, as cells, inside the map', () => {
    const cells = coveredCells(picking({ at: { x: 0, y: 0 }, feet: 5 }), map);
    expect(cells.map(cellCode).sort((a, b) => a - b)).toStrictEqual(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ]
        .map(cellCode)
        .sort((a, b) => a - b),
    );
  });

  test('are none when nothing is placed', () => {
    expect(coveredCells(picking({ shape: 'line', stage: 'origin' }), map)).toStrictEqual([]);
  });
});

describe('choosing the cell of the cursor', () => {
  test('finishes a sphere and a cube at the cursor', () => {
    expect(confirmPicking(picking())).toStrictEqual({
      kind: 'done',
      place: { center: { x: 3, y: 3 }, aim: null },
    });
    expect(confirmPicking(picking({ shape: 'cube' })).kind).toBe('done');
  });

  test('moves a cone or a line from its origin to its aim, the origin being the cursor', () => {
    const next = confirmPicking(picking({ shape: 'cone', stage: 'origin' }));
    expect(next).toStrictEqual({
      kind: 'next',
      picking: picking({ shape: 'cone', stage: 'aim', origin: { x: 3, y: 3 } }),
    });
    expect(confirmPicking(picking({ shape: 'line', stage: 'origin' })).kind).toBe('next');
  });

  test('finishes a cone or a line at its aim', () => {
    expect(confirmPicking(picking({ shape: 'line', stage: 'aim' }))).toStrictEqual({
      kind: 'done',
      place: { center: { x: 1, y: 1 }, aim: { x: 3, y: 3 } },
    });
  });

  test('refuses an aim on the origin, however close', () => {
    expect(
      confirmPicking(picking({ shape: 'cone', stage: 'aim', at: { x: 1, y: 1 } })),
    ).toStrictEqual({
      kind: 'same',
    });
    expect(confirmPicking(picking({ shape: 'cone', stage: 'aim', at: { x: 1, y: 2 } })).kind).toBe(
      'done',
    );
    expect(confirmPicking(picking({ shape: 'cone', stage: 'aim', at: { x: 2, y: 1 } })).kind).toBe(
      'done',
    );
  });
});

test('going back puts the cursor on the origin, at its step', () => {
  expect(backToOrigin(picking({ shape: 'cone', stage: 'aim' }))).toStrictEqual(
    picking({ shape: 'cone', stage: 'origin', at: { x: 1, y: 1 } }),
  );
});
