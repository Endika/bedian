import { expect, test } from 'vitest';
import {
  AMBIENT_CATEGORIES,
  AMBIENT_REACTIONS,
  type AmbientScript,
  isValidAmbientScript,
  MAX_LINES,
  MAX_TEXT_LENGTH,
  MAX_WANDER_RADIUS,
  MIN_LINES,
} from '../../../src/domain/ambient/AmbientScript';

const script = (patch: Record<string, unknown> = {}): unknown => ({
  id: 'persona-pregonera',
  name: 'Persona pregonera',
  description: 'Anuncia las novedades.',
  category: 'ciudad',
  size: 'medium',
  behaviour: { kind: 'idle' },
  lines: ['Uno', 'Dos', 'Tres'],
  reaction: 'greet',
  ...patch,
});

const valid = (patch?: Record<string, unknown>): boolean => isValidAmbientScript(script(patch));

test('a complete script is valid', () => {
  const parsed: AmbientScript = script() as AmbientScript;
  expect(isValidAmbientScript(parsed)).toBe(true);
});

test('what is not an object is not a script', () => {
  for (const value of [null, undefined, 'x', 3, true]) {
    expect(isValidAmbientScript(value), String(value)).toBe(false);
  }
});

test('the id is a lowercase slug', () => {
  for (const id of ['a', 'a1', 'a-b-c', '1-2']) expect(valid({ id }), id).toBe(true);
  for (const id of ['', 'A', 'a b', 'a_b', '-a', 'a-', 'a--b', 'á', 3, null]) {
    expect(valid({ id }), String(id)).toBe(false);
  }
});

test('name and description are clean, non-blank text of bounded length', () => {
  for (const field of ['name', 'description']) {
    expect(valid({ [field]: 'x'.repeat(MAX_TEXT_LENGTH) }), field).toBe(true);
    expect(valid({ [field]: 'x'.repeat(MAX_TEXT_LENGTH + 1) }), field).toBe(false);
    for (const bad of ['', '   ', 'a\nb', 4, undefined]) {
      expect(valid({ [field]: bad }), `${field} ${String(bad)}`).toBe(false);
    }
  }
});

test('every category and reaction is valid and anything else is not', () => {
  for (const category of AMBIENT_CATEGORIES) expect(valid({ category }), category).toBe(true);
  for (const reaction of AMBIENT_REACTIONS) expect(valid({ reaction }), reaction).toBe(true);
  expect(valid({ category: 'cielo' })).toBe(false);
  expect(valid({ category: 3 })).toBe(false);
  expect(valid({ reaction: 'attack' })).toBe(false);
  expect(valid({ reaction: undefined })).toBe(false);
});

test('the size is one of the four smallest', () => {
  for (const size of ['tiny', 'small', 'medium', 'large']) expect(valid({ size }), size).toBe(true);
  for (const size of ['huge', 'gargantuan', 'giant', 1])
    expect(valid({ size }), String(size)).toBe(false);
});

test('behaviours: idle and patrol, and wander with a radius from 1 to the maximum', () => {
  expect(valid({ behaviour: { kind: 'idle' } })).toBe(true);
  expect(valid({ behaviour: { kind: 'patrol' } })).toBe(true);
  expect(valid({ behaviour: { kind: 'wander', radius: 1 } })).toBe(true);
  expect(valid({ behaviour: { kind: 'wander', radius: MAX_WANDER_RADIUS } })).toBe(true);
  for (const radius of [0, -1, MAX_WANDER_RADIUS + 1, 1.5, '3', undefined]) {
    expect(valid({ behaviour: { kind: 'wander', radius } }), String(radius)).toBe(false);
  }
  for (const behaviour of [{ kind: 'run' }, {}, null, 'idle']) {
    expect(valid({ behaviour }), JSON.stringify(behaviour)).toBe(false);
  }
});

test('lines: from the minimum to the maximum, each clean text', () => {
  const lines = (count: number): string[] => Array.from({ length: count }, (_, i) => `Frase ${i}`);
  expect(valid({ lines: lines(MIN_LINES) })).toBe(true);
  expect(valid({ lines: lines(MAX_LINES) })).toBe(true);
  expect(valid({ lines: lines(MIN_LINES - 1) })).toBe(false);
  expect(valid({ lines: lines(MAX_LINES + 1) })).toBe(false);
  expect(valid({ lines: [...lines(MIN_LINES), ' '] })).toBe(false);
  expect(valid({ lines: 'Uno, dos, tres' })).toBe(false);
  expect(valid({ lines: undefined })).toBe(false);
});
