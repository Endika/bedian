import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
  canonicalOutcome,
  commitmentPreimage,
  computeCommitment,
  generateSalt,
  SALT_BYTES,
  type Sha256,
  toHex,
} from '../../../src/domain/dice/commitment';
import type { RollOutcome } from '../../../src/domain/dice/RollOutcome';
import { sequenceRng } from '../../fakes/sequenceRng';

const ID = 'd0000000-0000-4000-8000-000000000004';
const SPEC = '2d20kh1+5>=15';
const SALT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join('');
const OUTCOME: RollOutcome = {
  dice: [
    { term: 0, sides: 20, value: 14, discarded: false },
    { term: 0, sides: 20, value: 3, discarded: true },
  ],
  total: 19,
  success: true,
  hit: null,
};
const CANONICAL =
  '{"dice":[{"term":0,"sides":20,"value":14,"discarded":false},{"term":0,"sides":20,"value":3,"discarded":true}],"total":19,"success":true,"hit":null}';

const nodeSha256: Sha256 = async (data) =>
  new Uint8Array(createHash('sha256').update(data).digest());

describe('the canonical outcome', () => {
  test('is fixed text: keys in a set order, no spaces', () => {
    expect(canonicalOutcome(OUTCOME)).toBe(CANONICAL);
  });
});

describe('the preimage', () => {
  test('is five fields, each a 4 byte big-endian length and its UTF-8 bytes', () => {
    const bytes = commitmentPreimage(ID, SPEC, OUTCOME, SALT);
    const fields = ['bedian.roll.v1', ID, SPEC, CANONICAL, SALT];
    const expected = Buffer.concat(
      fields.flatMap((field) => {
        const text = Buffer.from(field, 'utf-8');
        const length = Buffer.alloc(4);
        length.writeUInt32BE(text.length);
        return [length, text];
      }),
    );
    expect(Buffer.from(bytes).equals(expected)).toBe(true);
    expect(bytes).toHaveLength(294);
    expect(toHex(bytes.slice(0, 18))).toBe('0000000e62656469616e2e726f6c6c2e7631');
  });
});

describe('the commitment', () => {
  test('is the SHA-256 of the preimage in lowercase hex, as an independent implementation gives', async () => {
    expect(await computeCommitment(nodeSha256, ID, SPEC, OUTCOME, SALT)).toBe(
      '4a37ed562206e5bf3cd538f613580cd3a9fac86e67d7729e041575d9e4b7848e',
    );
  });
});

describe('the salt', () => {
  test('is 32 bytes drawn from 0 to 255, as 64 lowercase hex characters', () => {
    const rng = sequenceRng(Array.from({ length: 32 }, (_, i) => 255 - i));
    const salt = generateSalt(rng);
    expect(SALT_BYTES).toBe(32);
    expect(salt).toMatch(/^[0-9a-f]{64}$/);
    expect(salt.startsWith('fffe')).toBe(true);
    expect(rng.asked).toHaveLength(32);
    expect(rng.asked.every(([min, max]) => min === 0 && max === 255)).toBe(true);
  });
});

describe('toHex', () => {
  test('pads every byte to two characters', () => {
    expect(toHex(Uint8Array.of(0, 1, 15, 16, 255))).toBe('00010f10ff');
    expect(toHex(new Uint8Array())).toBe('');
  });
});
