import { expect, test } from 'vitest';
import { MAX_DICE } from '../../../src/domain/dice/DiceSpec';
import { MAX_PURPOSE_LENGTH, parseRollBody } from '../../../src/server/dice/rollBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const roll = { campaignId: ID, spec: '1d20', purpose: 'Sigilo', requestKey: ID };
const read = {
  ...roll,
  campaignId: ID.toLowerCase(),
  requestKey: ID.toLowerCase(),
  visibility: 'public',
  source: 'server',
  faces: null,
};

test('a roll is public and of the server unless it says otherwise, and never brings its result', () => {
  expect(parseRollBody({ ...roll, seed: 7, outcome: 20 })).toStrictEqual(read);
  expect(parseRollBody({ ...roll, actorTokenId: null })).toStrictEqual(read);
  for (const visibility of ['public', 'gm', 'self']) {
    expect(parseRollBody({ ...roll, visibility })).toStrictEqual({ ...read, visibility });
  }
  expect(parseRollBody({ ...roll, source: 'server' })).toStrictEqual(read);
  expect(parseRollBody({ ...roll, purpose: '' })?.purpose).toBe('');
  expect(parseRollBody({ ...roll, purpose: '🎲'.repeat(MAX_PURPOSE_LENGTH) })).not.toBeNull();
  expect(
    slipsThrough(parseRollBody, roll, {
      campaignId: ['x'],
      requestKey: ['x', undefined],
      spec: [20, undefined],
      purpose: ['a'.repeat(MAX_PURPOSE_LENGTH + 1), 'a\nb', 5, undefined],
      visibility: ['secret', null],
      source: ['cloud', null],
      faces: [[20], null],
      actorTokenId: [ID, 0, ''],
    }),
  ).toStrictEqual([]);
});

test('a physical roll is public and says what each die showed', () => {
  const physical = { ...roll, source: 'physical', faces: [20] };
  expect(parseRollBody(physical)).toStrictEqual({ ...read, source: 'physical', faces: [20] });
  expect(parseRollBody({ ...physical, faces: Array(MAX_DICE).fill(1) })).not.toBeNull();
  expect(parseRollBody({ ...physical, faces: [] })).not.toBeNull();
  expect(
    slipsThrough(parseRollBody, physical, {
      faces: [undefined, [1.5], ['20'], Array(MAX_DICE + 1).fill(1)],
      visibility: ['gm', 'self'],
    }),
  ).toStrictEqual([]);
});
