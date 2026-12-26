import { rmSync, writeFileSync } from 'node:fs';

const TOKEN_BYTES = 32;

export const createToken = (randomBytes: (size: number) => Uint8Array): string =>
  Buffer.from(randomBytes(TOKEN_BYTES)).toString('base64url');

/** An existing file is removed first, as its mode would be kept. */
export function writeTokenFile(file: string, token: string): void {
  rmSync(file, { force: true });
  writeFileSync(file, token, { mode: 0o600 });
}
