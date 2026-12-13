import { rmSync, writeFileSync } from 'node:fs';

const TOKEN_BYTES = 32;

/** A token nobody can guess, from the given source of random bytes. */
export const createToken = (randomBytes: (size: number) => Uint8Array): string =>
  Buffer.from(randomBytes(TOKEN_BYTES)).toString('base64url');

/** Writes the token where only its owner can read it: a file that was there before is replaced, as its mode would be kept. */
export function writeTokenFile(file: string, token: string): void {
  rmSync(file, { force: true });
  writeFileSync(file, token, { mode: 0o600 });
}
