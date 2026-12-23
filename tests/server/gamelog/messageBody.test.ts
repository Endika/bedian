import { expect, test } from 'vitest';
import { parseMessageBody } from '../../../src/server/gamelog/messageBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const message = { campaignId: ID, requestKey: ID, style: 'speech', text: ' Hola ' };
const id = ID.toLowerCase();
const read = { campaignId: id, requestKey: id, style: 'speech', text: 'Hola' };

test('a message brings its style, its text and maybe who speaks, never who may read it', () => {
  expect(parseMessageBody({ ...message, actor: 'x', visibility: 'gm' })).toStrictEqual(read);
  expect(parseMessageBody({ ...message, tokenId: ID })).toStrictEqual({ ...read, tokenId: id });
  expect(
    slipsThrough(parseMessageBody, message, {
      campaignId: ['x'],
      requestKey: ['x', undefined],
      style: ['shout', undefined],
      text: [' ', 4],
      tokenId: ['x', '', null],
    }),
  ).toStrictEqual([]);
});
