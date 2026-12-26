// Generated from src/application/board/fogCodec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type FogMemory, fogFromBytes } from '../../domain/board/fog/FogMemory.ts';

/** 150 bytes for a 40x30 map. */
export function encodeFog(memory: FogMemory): string {
  return btoa(Array.from(memory.bits, (byte) => String.fromCharCode(byte)).join(''));
}

/** Null unless exactly what `encodeFog` writes: canonical base64, right length, no stray bits. */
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
