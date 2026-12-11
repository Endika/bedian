import type { RandomSource } from '../../application/character/wizard/RandomSource';

export function createCryptoRandom(source: Crypto = globalThis.crypto): RandomSource {
  return {
    seed: () => source.getRandomValues(new Uint32Array(1))[0] as number,
    characterId: () => source.randomUUID(),
  };
}
