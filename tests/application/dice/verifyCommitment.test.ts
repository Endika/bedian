import { describe, expect, test } from 'vitest';
import type { RollResult } from '../../../src/application/dice/RollMessage';
import { verifyCommitment, webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { computeCommitment } from '../../../src/domain/dice/commitment';

const ID = 'd0000000-0000-4000-8000-000000000004';
const SPEC = '1d20+5';
const SALT = 'ab'.repeat(32);
const RESULT: RollResult = {
  dice: [{ term: 0, sides: 20, value: 14, discarded: false }],
  total: 19,
  success: null,
  hit: null,
};

async function sealed() {
  const commitment = await computeCommitment(webCryptoSha256, ID, SPEC, RESULT, SALT);
  return { id: ID, spec: SPEC, commitment };
}

describe('verifying a commitment', () => {
  test('a correct result and salt verify', async () => {
    expect(await verifyCommitment(await sealed(), RESULT, SALT)).toBe('verified');
  });

  test('a changed salt fails', async () => {
    expect(await verifyCommitment(await sealed(), RESULT, 'cd'.repeat(32))).toBe('tampered');
  });

  test.each([
    ['a total', { ...RESULT, total: 20 }],
    ['a die', { ...RESULT, dice: [{ term: 0, sides: 20, value: 15, discarded: false }] }],
    ['a verdict', { ...RESULT, success: true }],
    ['a hit', { ...RESULT, hit: 'miss' as const }],
  ])('a changed %s fails', async (_name, result) => {
    expect(await verifyCommitment(await sealed(), result, SALT)).toBe('tampered');
  });

  test('a changed notation or id fails', async () => {
    const roll = await sealed();
    expect(await verifyCommitment({ ...roll, spec: '1d20+6' }, RESULT, SALT)).toBe('tampered');
    expect(await verifyCommitment({ ...roll, id: ID.replace('4', '5') }, RESULT, SALT)).toBe(
      'tampered',
    );
  });

  test('a different commitment fails', async () => {
    const roll = await sealed();
    expect(await verifyCommitment({ ...roll, commitment: '0'.repeat(64) }, RESULT, SALT)).toBe(
      'tampered',
    );
  });

  test('a revealed roll without a commitment is tampered, not sealed', async () => {
    expect(await verifyCommitment({ id: ID, spec: SPEC, commitment: null }, RESULT, SALT)).toBe(
      'tampered',
    );
  });

  test('a roll with no result, or no salt, is still sealed', async () => {
    const roll = await sealed();
    expect(await verifyCommitment(roll, null, SALT)).toBe('sealed');
    expect(await verifyCommitment(roll, RESULT, null)).toBe('sealed');
    expect(await verifyCommitment(roll, null, null)).toBe('sealed');
  });

  test('uses the digest it is given', async () => {
    const roll = await sealed();
    const seen: number[] = [];
    const status = await verifyCommitment(roll, RESULT, SALT, async (data) => {
      seen.push(data.length);
      return webCryptoSha256(data);
    });
    expect([status, seen.length]).toStrictEqual(['verified', 1]);
  });
});
