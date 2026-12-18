import { describe, expect, test } from 'vitest';
import { parseMessageBody } from '../../../src/server/gamelog/messageBody';

const CAMPAIGN = 'A0000000-0000-4000-8000-000000000001';
const KEY = 'B0000000-0000-4000-8000-000000000001';
const TOKEN = 'C0000000-0000-4000-8000-000000000001';
const valid = { campaignId: CAMPAIGN, requestKey: KEY, style: 'speech', text: ' Hola ' };

describe('parseMessageBody', () => {
  test('reads the known fields, lower cases the ids and cleans the text', () => {
    expect(parseMessageBody(valid)).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      requestKey: KEY.toLowerCase(),
      style: 'speech',
      text: 'Hola',
    });
  });

  test('reads the token that speaks, lower cased', () => {
    expect(parseMessageBody({ ...valid, tokenId: TOKEN })?.tokenId).toBe(TOKEN.toLowerCase());
  });

  test('has no token unless it comes', () => {
    expect(parseMessageBody(valid)).not.toHaveProperty('tokenId');
  });

  test.each([null, 4, 'nope', ''])('refuses the token %j that is not an id', (tokenId) => {
    expect(parseMessageBody({ ...valid, tokenId })).toBeNull();
  });

  test('ignores whatever else comes with it', () => {
    const read = parseMessageBody({ ...valid, actor: 'x', visibility: 'gm', seq: 4 });
    expect(Object.keys(read ?? {}).sort()).toStrictEqual([
      'campaignId',
      'requestKey',
      'style',
      'text',
    ]);
  });

  test.each([
    ['null', null],
    ['an array', []],
    ['a string', 'x'],
    ['no campaign', { ...valid, campaignId: undefined }],
    ['a bad campaign', { ...valid, campaignId: 'nope' }],
    ['no key', { ...valid, requestKey: undefined }],
    ['a bad key', { ...valid, requestKey: 'nope' }],
    ['a bad style', { ...valid, style: 'shout' }],
    ['no style', { ...valid, style: undefined }],
    ['a text that is not a string', { ...valid, text: 4 }],
    ['an empty text', { ...valid, text: '  ' }],
  ])('refuses %s', (_name, body) => expect(parseMessageBody(body)).toBeNull());
});
