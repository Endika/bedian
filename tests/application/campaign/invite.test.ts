import { describe, expect, test } from 'vitest';
import {
  inviteMailto,
  inviteTokenFromHash,
  inviteUrl,
} from '../../../src/application/campaign/invite';

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN-_0';

describe('inviteUrl', () => {
  test('puts the token after a hash on the join page under the base path', () => {
    expect(inviteUrl('https://x.test/bedian/', 'tok')).toBe('https://x.test/bedian/unirse#tok');
  });
});

describe('inviteTokenFromHash', () => {
  test('takes a token of 43 base64url characters, with or without the hash', () => {
    expect(TOKEN).toHaveLength(43);
    expect(inviteTokenFromHash(`#${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFromHash(TOKEN)).toBe(TOKEN);
  });

  test('refuses anything else', () => {
    expect(inviteTokenFromHash('')).toBeNull();
    expect(inviteTokenFromHash('#')).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN.slice(1)}`)).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN}a`)).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN.slice(1)}+`)).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN.slice(1)}=`)).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN.slice(1)}/`)).toBeNull();
    expect(inviteTokenFromHash(`##${TOKEN.slice(1)}`)).toBeNull();
    expect(inviteTokenFromHash(`#${TOKEN}\n`)).toBeNull();
    expect(inviteTokenFromHash(`x${TOKEN}`)).toBeNull();
  });

  test('accepts each class of character at both ends', () => {
    for (const char of ['a', 'z', 'A', 'Z', '0', '9', '-', '_']) {
      const token = `${char}${'b'.repeat(41)}${char}`;
      expect(inviteTokenFromHash(`#${token}`)).toBe(token);
    }
  });
});

describe('inviteMailto', () => {
  const url = 'https://x.test/bedian/unirse#tok';
  const mailto = inviteMailto('La mina & más', url);
  const query = new URLSearchParams(mailto.slice('mailto:?'.length));

  test('opens a message with no recipient', () => {
    expect(mailto.startsWith('mailto:?subject=')).toBe(true);
  });

  test('the subject names the table and the app', () => {
    expect(query.get('subject')).toBe('Te invito a jugar a La mina & más en Bedian');
  });

  test('the body carries the link and says it works once for seven days', () => {
    const body = query.get('body') ?? '';
    expect(body).toContain(url);
    expect(body).toContain('La mina & más');
    expect(body).toContain('Solo funciona una vez y caduca en 7 días.');
  });

  test('everything is percent-encoded, so no character can end a part early', () => {
    expect(mailto).not.toMatch(/ |&más|#|\n/);
    expect(mailto.split('&')).toHaveLength(2);
    expect(mailto).toContain('%23tok');
  });
});
