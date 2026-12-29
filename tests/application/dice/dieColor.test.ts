import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  contrastRatio,
  DEFAULT_DIE_COLOR,
  DIE_COLORS,
  dieColorOf,
  inkOn,
} from '../../../src/application/dice/dieColor';

describe('the palette', () => {
  test('has a default and ten colours to choose from, with unique ids', () => {
    expect(DIE_COLORS).toHaveLength(11);
    expect(DIE_COLORS[0]).toBe(DEFAULT_DIE_COLOR);
    expect(new Set(DIE_COLORS.map((color) => color.id)).size).toBe(11);
  });

  test('every colour has its numbers readable at AA', () => {
    for (const color of DIE_COLORS) {
      expect(contrastRatio(color.body, inkOn(color.body))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('dieColorOf', () => {
  test('finds a colour by its id', () => {
    expect(dieColorOf('azure').body).toBe('#2563b8');
  });

  test('falls back to the default for nothing, null or an id it does not know', () => {
    expect(dieColorOf(undefined)).toBe(DEFAULT_DIE_COLOR);
    expect(dieColorOf(null)).toBe(DEFAULT_DIE_COLOR);
    expect(dieColorOf('chartreuse')).toBe(DEFAULT_DIE_COLOR);
  });
});

describe('contrastRatio', () => {
  test('is 21 for black on white and 1 for a colour on itself, whatever the order', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5);
  });
});

describe('the straight stretch of the curve', () => {
  const againstWhite = (byte: number) => {
    const hex = byte.toString(16).padStart(2, '0');
    return contrastRatio(`#${hex}${hex}${hex}`, '#ffffff');
  };

  test('divides a dark channel by 12.92, up to byte 10', () => {
    expect(againstWhite(5)).toBeCloseTo(20.38137041, 6);
    expect(againstWhite(10)).toBeCloseTo(19.79814572, 6);
  });

  test('follows the power curve from byte 11 on', () => {
    expect(againstWhite(11)).toBeCloseTo(19.68262765, 6);
  });
});

describe('inkOn', () => {
  test('is dark on a light body and light on a dark one', () => {
    expect(inkOn('#e8dcc0')).toBe('#1a140c');
    expect(inkOn('#1c1c1f')).toBe('#fffaf0');
    expect(inkOn('#ffffff')).toBe('#1a140c');
    expect(inkOn('#000000')).toBe('#fffaf0');
  });
});

test('the database accepts the ids of the palette and no other', () => {
  const sql = readFileSync('supabase/migrations/20270914000000_schema.sql', 'utf8');
  const lists = [...sql.matchAll(/die_color = ANY \(ARRAY\[([^\]]*)\]/g)];
  expect(lists).toHaveLength(1);
  const ids = [...(lists[0]?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((match) => match[1]);
  expect(ids).toEqual(DIE_COLORS.map((color) => color.id));
});
