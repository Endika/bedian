import { describe, expect, test } from 'vitest';
import { BOARD_NAME_MAX_LENGTH, cleanBoardName } from '../../../src/domain/board/boardName';

describe('cleanBoardName', () => {
  test('the limit is sixty characters', () => {
    expect(BOARD_NAME_MAX_LENGTH).toBe(60);
  });

  test('keeps a name as it is and takes only the spaces around it, as the database does', () => {
    expect(cleanBoardName('Sala del trono')).toBe('Sala del trono');
    expect(cleanBoardName('  Sala del trono  ')).toBe('Sala del trono');
    expect(cleanBoardName('\u00a0Sala\u00a0')).toBe('\u00a0Sala\u00a0');
    expect(cleanBoardName(' \t Sala del trono  ')).toBeNull();
  });

  test('accepts one character and sixty, counting code points and not units', () => {
    expect(cleanBoardName('x')).toBe('x');
    expect(cleanBoardName('ñ'.repeat(60))).toBe('ñ'.repeat(60));
    expect(cleanBoardName('😀'.repeat(60))).toBe('😀'.repeat(60));
  });

  test('refuses nothing, sixty-one characters, and the spaces that count only after trimming', () => {
    expect(cleanBoardName('')).toBeNull();
    expect(cleanBoardName('   ')).toBeNull();
    expect(cleanBoardName('ñ'.repeat(61))).toBeNull();
    expect(cleanBoardName(`  ${'x'.repeat(61)}  `)).toBeNull();
    expect(cleanBoardName(`  ${'x'.repeat(60)}  `)).toBe('x'.repeat(60));
  });

  test('refuses control characters, line breaks and lone surrogates inside', () => {
    expect(cleanBoardName('Sala\ndel trono')).toBeNull();
    expect(cleanBoardName('Sala\u0007')).toBeNull();
    expect(cleanBoardName('Sala\ud800')).toBeNull();
  });
});
