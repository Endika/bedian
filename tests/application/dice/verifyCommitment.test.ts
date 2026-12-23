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

  test.each([
    ['a die', { ...RESULT, dice: [{ term: 0, sides: 20, value: 15, discarded: false }] }],
  ])('a changed %s fails', async (_name, result) => {
    expect(await verifyCommitment(await sealed(), result, SALT)).toBe('tampered');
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
});
