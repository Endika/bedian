import { describe, expect, test } from 'vitest';
import {
  type AreaForm,
  areaOf,
  BLANK_AREA,
  creaturesIn,
  MIN_AREA_FEET,
  reachFeet,
} from '../../../src/application/combat/areaForm';
import { NO_AREA_PLACED } from '../../../src/application/combat/areaTexts';
import { boardToken } from '../../server/board/boardFixtures';

const map = { width: 10, height: 10, cellFeet: 5 };
const form = (changes: Partial<AreaForm> = {}): AreaForm => ({
  shape: 'sphere',
  reach: '6',
  center: { x: 4, y: 4 },
  aim: null,
  ...changes,
});

describe('the reach typed', () => {
  test('is read in the unit of the table', () => {
    expect(reachFeet('6', 'm')).toBe(20);
    expect(reachFeet('4,5', 'm')).toBe(15);
    expect(reachFeet(' 20 ', 'ft')).toBe(20);
  });

  test('is a cell at least and the most the server takes at most', () => {
    expect(reachFeet('1.5', 'm')).toBe(MIN_AREA_FEET);
    expect(reachFeet('4', 'ft')).toBeNull();
    expect(reachFeet('5', 'ft')).toBe(5);
    expect(reachFeet('60', 'ft')).toBe(60);
    expect(reachFeet('61', 'ft')).toBeNull();
    expect(reachFeet('18', 'm')).toBe(60);
    expect(reachFeet('19.5', 'm')).toBeNull();
  });

  test('is not read when it is not a distance of the table', () => {
    expect(reachFeet('', 'm')).toBeNull();
    expect(reachFeet('7', 'm')).toBeNull();
    expect(reachFeet('mucho', 'ft')).toBeNull();
  });
});

describe('the area of the form', () => {
  test('is none without a shape, whatever else was typed', () => {
    expect(areaOf(BLANK_AREA, 'm')).toStrictEqual({ ok: true, value: null });
    expect(areaOf({ ...form(), shape: '' }, 'm')).toStrictEqual({ ok: true, value: null });
  });

  test('is a sphere or a cube on its centre, without an aim', () => {
    expect(areaOf(form(), 'm')).toStrictEqual({
      ok: true,
      value: { shape: 'sphere', x: 4, y: 4, feet: 20 },
    });
    expect(areaOf(form({ shape: 'cube', aim: { x: 1, y: 1 } }), 'm')).toStrictEqual({
      ok: true,
      value: { shape: 'cube', x: 4, y: 4, feet: 20 },
    });
  });

  test('is a cone or a line from its origin towards its aim', () => {
    expect(areaOf(form({ shape: 'cone', aim: { x: 6, y: 4 } }), 'm')).toStrictEqual({
      ok: true,
      value: { shape: 'cone', x: 4, y: 4, feet: 20, aim: { x: 6, y: 4 } },
    });
    expect(areaOf(form({ shape: 'line', aim: { x: 6, y: 4 } }), 'm')).toMatchObject({ ok: true });
  });

  test('says the range when the reach is not one', () => {
    expect(areaOf(form({ reach: '' }), 'm')).toStrictEqual({
      ok: false,
      message: 'Un múltiplo de 1,5 m de 1,5 a 18 m.',
    });
    expect(areaOf(form({ reach: '4' }), 'ft')).toStrictEqual({
      ok: false,
      message: 'Un número entero de 5 a 60 pies.',
    });
  });

  test('asks to place it when no cell was chosen, or no aim for a cone or a line', () => {
    const asked = { ok: false, message: NO_AREA_PLACED };
    expect(areaOf(form({ center: null }), 'm')).toStrictEqual(asked);
    expect(areaOf(form({ shape: 'cone', aim: null }), 'm')).toStrictEqual(asked);
    expect(areaOf(form({ shape: 'line', aim: null }), 'm')).toStrictEqual(asked);
    expect(areaOf(form({ shape: 'cube', aim: null }), 'm')).toMatchObject({ ok: true });
  });

  test('checks the reach before the cell', () => {
    expect(areaOf(form({ reach: '', center: null }), 'm')).toMatchObject({
      ok: false,
      message: expect.stringContaining('1,5'),
    });
  });
});

describe('the creatures on an area', () => {
  const template = { shape: 'sphere' as const, x: 4, y: 4, feet: 5 };
  const at = (id: string, x: number, y: number, size = 1) => boardToken({ id, x, y, size });

  test('are those with a cell in it', () => {
    const tokens = [at('in', 4, 4), at('edge', 5, 4), at('out', 6, 4), at('far', 0, 0)];
    expect(creaturesIn(template, map, tokens).map(({ id }) => id)).toStrictEqual(['in', 'edge']);
  });

  test('include a big one that only a corner of reaches', () => {
    const big = at('big', 2, 3, 2);
    expect(creaturesIn(template, map, [big]).map(({ id }) => id)).toStrictEqual(['big']);
    expect(creaturesIn(template, map, [at('bigger', 2, 5, 2)])).toStrictEqual([]);
    expect(creaturesIn(template, map, [at('under', 4, 2, 2)]).map(({ id }) => id)).toStrictEqual([
      'under',
    ]);
    expect(creaturesIn(template, map, [at('side', 5, 5, 2)]).map(({ id }) => id)).toStrictEqual([]);
  });

  test('keep the order of the tokens', () => {
    const tokens = [at('b', 5, 4), at('a', 4, 4)];
    expect(creaturesIn(template, map, tokens).map(({ id }) => id)).toStrictEqual(['b', 'a']);
  });
});
