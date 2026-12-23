import { describe, expect, test } from 'vitest';
import {
  cleanMessageText,
  isMessageStyle,
  MAX_MESSAGE_LENGTH,
  MESSAGE_STYLES,
} from '../../../src/domain/gamelog/message';

describe('isMessageStyle', () => {
  test.each(MESSAGE_STYLES)('accepts %s', (style) => expect(isMessageStyle(style)).toBe(true));
  test.each([''])('refuses %s', (value) => expect(isMessageStyle(value)).toBe(false));
});

describe('cleanMessageText', () => {
  test('keeps a plain text', () => expect(cleanMessageText('Hola')).toBe('Hola'));

  test('takes the blank space around it, and not the space inside', () => {
    expect(cleanMessageText(' \n Hola  mundo\t\n')).toBe('Hola  mundo');
  });

  test('allows exactly the limit and refuses one more, counting characters not bytes', () => {
    expect(cleanMessageText('á'.repeat(MAX_MESSAGE_LENGTH))).toBe('á'.repeat(MAX_MESSAGE_LENGTH));
    expect(cleanMessageText('á'.repeat(MAX_MESSAGE_LENGTH + 1))).toBeNull();
    expect(cleanMessageText('😀'.repeat(MAX_MESSAGE_LENGTH))).not.toBeNull();
  });
});
