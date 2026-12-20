import { expect, test } from 'vitest';
import { sameClue } from '../../../src/domain/board/clues';
import type { Clue } from '../../../src/domain/board/GridMap';

const clue: Clue = { text: 'Un siseo', sense: 'sound', feet: 15 };

test('two clues are the same when the words, the sense and the distance are', () => {
  expect(sameClue(clue, { ...clue })).toBe(true);
  expect(sameClue(clue, { ...clue, text: 'Otro' })).toBe(false);
  expect(sameClue(clue, { ...clue, sense: 'smell' })).toBe(false);
  expect(sameClue(clue, { ...clue, feet: 20 })).toBe(false);
});

test('a zone without a clue is the same as another without one, and differs from one with it', () => {
  expect(sameClue(undefined, undefined)).toBe(true);
  expect(sameClue(clue, undefined)).toBe(false);
  expect(sameClue(undefined, clue)).toBe(false);
});
