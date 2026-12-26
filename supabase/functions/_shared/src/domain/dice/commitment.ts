// Generated from src/domain/dice/commitment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Rng } from '../shared/Rng.ts';
import type { RollOutcome } from './RollOutcome.ts';

/** The caller brings it: WebCrypto in the browser and in Deno. */
export type Sha256 = (data: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>;

/**
 * Domain separation: the first field of every preimage, so no other hash can be mistaken for it.
 */
const COMMITMENT_TAG = 'bedian.roll.v1';

export const SALT_BYTES = 32;

const encoder = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** `SALT_BYTES` as lowercase hex. */
export function generateSalt(rng: Rng): string {
  return toHex(Uint8Array.from({ length: SALT_BYTES }, () => rng.nextInt(0, 255)));
}

export function canonicalOutcome(outcome: RollOutcome): string {
  const dice = outcome.dice.map(
    ({ term, sides, value, discarded }) =>
      `{"term":${term},"sides":${sides},"value":${value},"discarded":${discarded}}`,
  );
  return `{"dice":[${dice.join(',')}],"total":${outcome.total},"success":${JSON.stringify(outcome.success)},"hit":${JSON.stringify(outcome.hit)}}`;
}

/**
 * Each field as a 4 byte big-endian length then its UTF-8 bytes, so the split between fields is
 * unambiguous.
 */
export function commitmentPreimage(
  rollId: string,
  spec: string,
  outcome: RollOutcome,
  salt: string,
): Uint8Array<ArrayBuffer> {
  const fields = [COMMITMENT_TAG, rollId, spec, canonicalOutcome(outcome), salt].map((field) =>
    encoder.encode(field),
  );
  const bytes = new Uint8Array(fields.reduce((size, field) => size + 4 + field.length, 0));
  const view = new DataView(bytes.buffer);
  let offset = 0;
  for (const field of fields) {
    view.setUint32(offset, field.length);
    bytes.set(field, offset + 4);
    offset += 4 + field.length;
  }
  return bytes;
}

export async function computeCommitment(
  sha256: Sha256,
  rollId: string,
  spec: string,
  outcome: RollOutcome,
  salt: string,
): Promise<string> {
  return toHex(await sha256(commitmentPreimage(rollId, spec, outcome, salt)));
}
