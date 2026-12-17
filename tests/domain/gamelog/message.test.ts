import { describe, expect, test } from 'vitest';
import {
  cleanMessageText,
  isMessageStyle,
  MAX_MESSAGE_LENGTH,
  MESSAGE_STYLES,
} from '../../../src/domain/gamelog/message';

describe('isMessageStyle', () => {
  test.each(MESSAGE_STYLES)('accepts %s', (style) => expect(isMessageStyle(style)).toBe(true));
  test.each(['shout', '', 'ACTION', null, 3])('refuses %s', (value) =>
    expect(isMessageStyle(value)).toBe(false),
  );
});

describe('cleanMessageText', () => {
  test('keeps a plain text', () => expect(cleanMessageText('Hola')).toBe('Hola'));

  test('takes the blank space around it, and not the space inside', () => {
    expect(cleanMessageText(' \n Hola  mundo\t\n')).toBe('Hola  mundo');
  });

  test('keeps line breaks inside the text', () => expect(cleanMessageText('a\nb')).toBe('a\nb'));

  test.each(['', '   ', '\n\t'])('refuses %j as empty', (text) =>
    expect(cleanMessageText(text)).toBeNull(),
  );

  test('allows exactly the limit and refuses one more, counting characters not bytes', () => {
    expect(cleanMessageText('á'.repeat(MAX_MESSAGE_LENGTH))).toBe('á'.repeat(MAX_MESSAGE_LENGTH));
    expect(cleanMessageText('á'.repeat(MAX_MESSAGE_LENGTH + 1))).toBeNull();
    expect(cleanMessageText('😀'.repeat(MAX_MESSAGE_LENGTH))).not.toBeNull();
  });

  test.each(['a\u0000b', 'a\u0007b', 'a‮b', 'a\tb'])(
    'refuses a control or format character in %j',
    (text) => expect(cleanMessageText(text)).toBeNull(),
  );
});
