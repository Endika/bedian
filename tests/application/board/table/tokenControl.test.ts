import { describe, expect, test } from 'vitest';
import {
  arrowStep,
  mayMove,
  nextToken,
  tokenAt,
} from '../../../../src/application/board/table/tokenControl';
import { boardToken } from '../../../server/board/boardFixtures';

describe('who moves a token', () => {
  const token = boardToken({ ownerId: 'u1' });

  test('its owner does', () => {
    expect(mayMove(token, 'u1', 'player')).toBe(true);
    expect(mayMove(token, 'u1', null)).toBe(true);
  });

  test('another player does not', () => {
    expect(mayMove(token, 'u2', 'player')).toBe(false);
    expect(mayMove(token, 'u2', null)).toBe(false);
  });

  test('the game master moves any, with or without an owner', () => {
    expect(mayMove(token, 'gm', 'gm')).toBe(true);
    expect(mayMove(boardToken({ ownerId: null }), 'gm', 'gm')).toBe(true);
    expect(mayMove(boardToken({ ownerId: null }), 'u1', 'player')).toBe(false);
  });
});

describe('the token on a cell', () => {
  const small = { id: 'a', x: 1, y: 1, size: 1 };
  const big = { id: 'b', x: 3, y: 3, size: 2 };

  test('covers every cell of its footprint and no other', () => {
    expect(tokenAt([small, big], { x: 1, y: 1 })).toBe(small);
    expect(tokenAt([small, big], { x: 4, y: 4 })).toBe(big);
    expect(tokenAt([small, big], { x: 3, y: 4 })).toBe(big);
    expect(tokenAt([small, big], { x: 4, y: 3 })).toBe(big);
    expect(tokenAt([small, big], { x: 5, y: 4 })).toBeNull();
    expect(tokenAt([small, big], { x: 4, y: 5 })).toBeNull();
    expect(tokenAt([small, big], { x: 2, y: 1 })).toBeNull();
    expect(tokenAt([small, big], { x: 1, y: 2 })).toBeNull();
    expect(tokenAt([small, big], { x: 0, y: 1 })).toBeNull();
    expect(tokenAt([small, big], { x: 1, y: 0 })).toBeNull();
    expect(tokenAt([big], { x: 2, y: 3 })).toBeNull();
    expect(tokenAt([big], { x: 3, y: 2 })).toBeNull();
  });

  test('the last one drawn wins where two overlap', () => {
    const above = { id: 'c', x: 1, y: 1, size: 1 };
    expect(tokenAt([small, above], { x: 1, y: 1 })).toBe(above);
  });
});

describe('arrow keys', () => {
  test('each asks one cell in its direction and names the side', () => {
    expect(arrowStep('ArrowUp')).toStrictEqual({ dx: 0, dy: -1, side: 'up' });
    expect(arrowStep('ArrowDown')).toStrictEqual({ dx: 0, dy: 1, side: 'down' });
    expect(arrowStep('ArrowLeft')).toStrictEqual({ dx: -1, dy: 0, side: 'left' });
    expect(arrowStep('ArrowRight')).toStrictEqual({ dx: 1, dy: 0, side: 'right' });
  });

  test('other keys, even those of Object, ask nothing', () => {
    expect(arrowStep('a')).toBeNull();
    expect(arrowStep('constructor')).toBeNull();
  });
});

describe('going through the tokens', () => {
  const at = (id: string, x: number, y: number) => ({ id, x, y });
  const row = () => [at('c', 2, 0), at('a', 0, 0), at('d', 0, 3), at('b', 1, 0)];

  test('is in reading order, row by row and left to right', () => {
    expect(nextToken(row(), 'a', 1)?.id).toBe('b');
    expect(nextToken(row(), 'b', 1)?.id).toBe('c');
    expect(nextToken(row(), 'c', 1)?.id).toBe('d');
  });

  test('reads a lower row after a higher one, and each row from the left', () => {
    const rows = () => [at('z', 5, 2), at('p', 2, 1), at('q', 0, 1)];
    expect(nextToken(rows(), null, 1)?.id).toBe('q');
    expect(nextToken(rows(), 'q', 1)?.id).toBe('p');
    expect(nextToken(rows(), 'p', 1)?.id).toBe('z');
  });

  test('goes round at the ends', () => {
    expect(nextToken(row(), 'd', 1)?.id).toBe('a');
    expect(nextToken(row(), 'a', -1)?.id).toBe('d');
    expect(nextToken(row(), 'c', -1)?.id).toBe('b');
  });

  test('starts at the first going on and at the last going back when none is current', () => {
    expect(nextToken(row(), null, 1)?.id).toBe('a');
    expect(nextToken(row(), 'gone', 1)?.id).toBe('a');
    expect(nextToken(row(), null, -1)?.id).toBe('d');
  });

  test('stays on the only token', () => {
    expect(nextToken([at('a', 0, 0)], 'a', 1)?.id).toBe('a');
    expect(nextToken([at('a', 0, 0)], 'a', -1)?.id).toBe('a');
  });

  test('is none without tokens', () => {
    expect(nextToken([], null, 1)).toBeNull();
    expect(nextToken([], null, -1)).toBeNull();
  });

  test('does not reorder what it is given', () => {
    const given = row();
    nextToken(given, null, 1);
    expect(given.map((token) => token.id)).toStrictEqual(['c', 'a', 'd', 'b']);
  });
});
