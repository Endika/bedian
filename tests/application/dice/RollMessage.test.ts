import { describe, expect, test } from 'vitest';
import {
  isOpen,
  rollMessageFromRow,
  rollSecretFromRow,
} from '../../../src/application/dice/RollMessage';
import { canonicalOutcome } from '../../../src/domain/dice/commitment';

const HASH = 'a'.repeat(64);
const SALT = 'b'.repeat(64);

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
  salt: null,
  source: 'server',
  request_key: 'k1',
  created_at: '2026-12-14T10:00:00.123456+00:00',
});

const sealed = () => ({
  ...row(),
  visibility: 'gm',
  commitment: HASH,
  outcome: null,
  total: null,
  success: null,
});

const revealed = () => ({ ...row(), visibility: 'gm', commitment: HASH, salt: SALT });

describe('a row of rolls', () => {
  test('becomes the message the client paints, without the request key', () => {
    expect(rollMessageFromRow(row())).toStrictEqual({
      id: 'r1',
      campaignId: 'c1',
      actorId: 'u1',
      actorTokenId: null,
      spec: '2d6+1>=7',
      purpose: 'Ataque',
      result: {
        dice: [
          { term: 0, sides: 6, value: 4, discarded: false },
          { term: 0, sides: 6, value: 2, discarded: true },
        ],
        total: 5,
        success: false,
        hit: 'miss',
      },
      animSeed: 4294967295,
      visibility: 'public',
      commitment: null,
      salt: null,
      source: 'server',
      createdAt: '2026-12-14T10:00:00.123456+00:00',
    });
  });

  test('keeps a token and an AI source', () => {
    const message = rollMessageFromRow({
      ...row(),
      actor_token_id: 't1',
      source: 'ai',
      anim_seed: 0,
    });
    expect(message).toMatchObject({ actorTokenId: 't1', source: 'ai', animSeed: 0 });
  });

  test('reads a physical roll, which is public and has no seed', () => {
    expect(rollMessageFromRow({ ...row(), source: 'physical', anim_seed: 0 })).toMatchObject({
      source: 'physical',
      animSeed: 0,
      visibility: 'public',
    });
  });

  test('takes the verdicts of a spec without comparison and with a hit', () => {
    const open = {
      ...row(),
      success: null,
      outcome: { ...row().outcome, success: null, hit: null },
    };
    expect(rollMessageFromRow(open)?.result).toMatchObject({ success: null, hit: null });
    for (const hit of ['hits', 'hits-if-slow', 'miss']) {
      expect(
        rollMessageFromRow({ ...row(), outcome: { ...row().outcome, hit } })?.result?.hit,
      ).toBe(hit);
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
    ['a public roll with a commitment', { ...row(), commitment: HASH }],
    ['a public roll with a salt', { ...row(), salt: HASH }],
    ['a public roll without a result', { ...row(), outcome: null, total: null }],
    ['a commitment that is not hex', { ...sealed(), commitment: 'abc' }],
    ['a commitment in capitals', { ...sealed(), commitment: HASH.toUpperCase() }],
    ['a hidden roll without a commitment', { ...sealed(), commitment: null }],
    ['a sealed roll with a total', { ...sealed(), total: 5 }],
    ['a sealed roll with a verdict', { ...sealed(), success: true }],
    ['a sealed roll with a salt', { ...sealed(), salt: SALT }],
    ['a result without its salt', { ...revealed(), salt: null }],
    ['a salt that is not hex', { ...revealed(), salt: 'xyz' }],
    ['a revealed roll without a total', { ...revealed(), total: null }],
    ['a physical roll with a seed', { ...row(), source: 'physical', anim_seed: 1 }],
    ['a physical roll for the gm', { ...sealed(), source: 'physical', anim_seed: 0 }],
    [
      'a physical roll for oneself',
      { ...sealed(), source: 'physical', visibility: 'self', anim_seed: 0 },
    ],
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

describe('a hidden row', () => {
  test('sealed has no result and no salt, and says so', () => {
    const message = rollMessageFromRow(sealed());
    expect(message).toMatchObject({
      visibility: 'gm',
      commitment: HASH,
      result: null,
      salt: null,
    });
    expect(message && isOpen(message)).toBe(false);
  });

  test('revealed has its result, its salt and the commitment together', () => {
    const message = rollMessageFromRow(revealed());
    expect(message).toMatchObject({ visibility: 'gm', commitment: HASH, salt: SALT });
    expect(message?.result?.total).toBe(5);
    expect(message && isOpen(message)).toBe(true);
  });

  test('is read for a person too', () => {
    expect(rollMessageFromRow({ ...sealed(), visibility: 'self' })?.visibility).toBe('self');
  });

  test('is refused with a seed outside 32 bits', () => {
    expect(rollMessageFromRow({ ...sealed(), anim_seed: 4294967296 })).toBeNull();
    expect(rollMessageFromRow({ ...sealed(), anim_seed: -1 })).toBeNull();
  });
});

describe('a row of roll secrets', () => {
  const secret = () => ({
    roll_id: 'r1',
    outcome: row().outcome,
    outcome_text: canonicalOutcome(row().outcome as never),
    total: 5,
    success: false,
    salt: SALT,
    created_at: '2026-12-14T10:00:00+00:00',
  });

  test('becomes the result and the salt', () => {
    expect(rollSecretFromRow(secret())).toStrictEqual({
      rollId: 'r1',
      result: row().outcome,
      salt: SALT,
    });
  });

  test.each([
    ['null', null],
    ['an extra column', { ...secret(), x: 1 }],
    ['a salt that is not hex', { ...secret(), salt: 'abc' }],
    ['a salt inside a list', { ...secret(), salt: [SALT] }],
    ['a total that disagrees', { ...secret(), total: 6 }],
    ['a verdict that disagrees', { ...secret(), success: true }],
    ['no outcome', { ...secret(), outcome: null }],
    ['a text that is not the canonical outcome', { ...secret(), outcome_text: '{}' }],
    ['no text', { ...secret(), outcome_text: undefined }],
  ])('is refused with %s', (_name, value) => {
    expect(rollSecretFromRow(value)).toBeNull();
  });

  test('lets an unexpected error rise instead of hiding it', () => {
    const hostile = new Proxy(secret(), {
      get() {
        throw new RangeError('boom');
      },
      ownKeys() {
        return Object.keys(secret());
      },
    });
    expect(() => rollSecretFromRow(hostile)).toThrow('boom');
  });
});
