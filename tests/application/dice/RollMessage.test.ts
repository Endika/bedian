import { describe, expect, test } from 'vitest';
import { rollMessageFromRow } from '../../../src/application/dice/RollMessage';

const row = () => ({
  id: 'r1',
  campaign_id: 'c1',
  actor_id: 'u1',
  actor_token_id: null,
  spec: '2d6+1>=7',
  purpose: 'Ataque',
  outcome: {
    dice: [
      { term: 0, sides: 6, value: 4, discarded: false },
      { term: 0, sides: 6, value: 2, discarded: true },
    ],
    total: 5,
    success: false,
    hit: 'miss',
  },
  total: 5,
  success: false,
  anim_seed: 4294967295,
  visibility: 'public',
  commitment: null,
  source: 'server',
  request_key: 'k1',
  created_at: '2026-12-14T10:00:00.123456+00:00',
});

describe('a row of rolls', () => {
  test('becomes the message the client paints, without the request key', () => {
    expect(rollMessageFromRow(row())).toStrictEqual({
      id: 'r1',
      campaignId: 'c1',
      actorId: 'u1',
      actorTokenId: null,
      spec: '2d6+1>=7',
      purpose: 'Ataque',
      dice: [
        { term: 0, sides: 6, value: 4, discarded: false },
        { term: 0, sides: 6, value: 2, discarded: true },
      ],
      total: 5,
      success: false,
      hit: 'miss',
      animSeed: 4294967295,
      visibility: 'public',
      commitment: null,
      source: 'server',
      createdAt: '2026-12-14T10:00:00.123456+00:00',
    });
  });

  test('keeps a token, a commitment, a hidden roll and an AI source', () => {
    const message = rollMessageFromRow({
      ...row(),
      actor_token_id: 't1',
      commitment: 'abc',
      visibility: 'gm',
      source: 'ai',
      anim_seed: 0,
    });
    expect(message).toMatchObject({
      actorTokenId: 't1',
      commitment: 'abc',
      visibility: 'gm',
      source: 'ai',
      animSeed: 0,
    });
  });

  test('takes the verdicts of a spec without comparison and with a hit', () => {
    const open = {
      ...row(),
      success: null,
      outcome: { ...row().outcome, success: null, hit: null },
    };
    expect(rollMessageFromRow(open)).toMatchObject({ success: null, hit: null });
    for (const hit of ['hits', 'hits-if-slow', 'miss']) {
      expect(rollMessageFromRow({ ...row(), outcome: { ...row().outcome, hit } })?.hit).toBe(hit);
    }
  });

  const broken: [string, unknown][] = [
    ['null', null],
    ['an array', []],
    ['a missing column', (({ purpose: _p, ...rest }) => rest)(row())],
    ['an extra column', { ...row(), secret: 1 }],
    ['an id that is a number', { ...row(), id: 1 }],
    ['a total that is a string', { ...row(), total: '5' }],
    ['a total that is not whole', { ...row(), total: 5.5 }],
    ['a success that is a string', { ...row(), success: 'no' }],
    ['a total that disagrees with the outcome', { ...row(), total: 6 }],
    ['a success that disagrees with the outcome', { ...row(), success: true }],
    ['a seed over 32 bits', { ...row(), anim_seed: 4294967296 }],
    ['a negative seed', { ...row(), anim_seed: -1 }],
    ['a visibility that is unknown', { ...row(), visibility: 'everyone' }],
    ['a source that is unknown', { ...row(), source: 'client' }],
    ['an outcome that is not an object', { ...row(), outcome: 'x' }],
    ['an outcome with an extra key', { ...row(), outcome: { ...row().outcome, seed: 1 } }],
    ['a verdict that is unknown', { ...row(), outcome: { ...row().outcome, hit: 'crit' } }],
    ['dice that are not a list', { ...row(), outcome: { ...row().outcome, dice: {} } }],
    [
      'a die with an extra key',
      {
        ...row(),
        outcome: {
          ...row().outcome,
          dice: [{ term: 0, sides: 6, value: 1, discarded: false, x: 1 }],
        },
      },
    ],
    [
      'a die with a value that is a string',
      {
        ...row(),
        outcome: { ...row().outcome, dice: [{ term: 0, sides: 6, value: '1', discarded: false }] },
      },
    ],
  ];
  test.each(broken)('is refused with %s', (_name, value) => {
    expect(rollMessageFromRow(value)).toBeNull();
  });

  test('lets an unexpected error rise instead of hiding it', () => {
    const hostile = new Proxy(row(), {
      get() {
        throw new RangeError('boom');
      },
      ownKeys() {
        return Object.keys(row());
      },
    });
    expect(() => rollMessageFromRow(hostile)).toThrow('boom');
  });
});
