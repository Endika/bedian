// Generated from src/application/board/fogCodec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type FogMemory, fogFromBytes } from '../../domain/board/fog/FogMemory.ts';

/** The memory as base64: 150 bytes for a 40x30 map. */
export function encodeFog(memory: FogMemory): string {
  return btoa(Array.from(memory.bits, (byte) => String.fromCharCode(byte)).join(''));
}

/**
 * The memory for a map of that size, or null when the text is not exactly what `encodeFog` writes
 * for it: not base64, not canonical base64, the wrong length or stray bits.
 */
export function decodeFog(text: string, width: number, height: number): FogMemory | null {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    return null;
  }
  const memory = fogFromBytes(
    width,
    height,
    Uint8Array.from(binary, (char) => char.charCodeAt(0)),
  );
  return memory !== null && encodeFog(memory) === text ? memory : null;
}
