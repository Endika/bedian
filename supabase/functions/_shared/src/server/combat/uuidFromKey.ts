// Generated from src/server/combat/uuidFromKey.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Sha256, toHex } from '../../domain/dice/commitment.ts';

const encoder = new TextEncoder();

/** UUID v5 version and variant bits. */
const VERSION_5 = 0x50;
const VARIANT = 0x80;

/** The same `key` and `n` give the same id, so a redone action meets the same rolls and lines. */
export async function uuidFromKey(sha256: Sha256, key: string, n: number): Promise<string> {
  const digest = await sha256(encoder.encode(`bedian.combat.v1:${key}:${n}`));
  const bytes = Uint8Array.from(digest.subarray(0, 16));
  bytes[6] = ((bytes[6] as number) & 0x0f) | VERSION_5;
  bytes[8] = ((bytes[8] as number) & 0x3f) | VARIANT;
  const hex = toHex(bytes);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/** The same order every time. */
export function idsFromKey(sha256: Sha256, key: string): () => Promise<string> {
  let next = 0;
  return () => uuidFromKey(sha256, key, next++);
}
