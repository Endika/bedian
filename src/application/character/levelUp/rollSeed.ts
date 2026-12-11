/**
 * The seed of the hit points die of a level: the same character reaching the same level always
 * rolls the same, so leaving the step, picking another class or reloading cannot buy another throw.
 */
export function hitPointSeed(characterId: string, levelReached: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${characterId}:${levelReached}`) {
    hash = Math.imul(hash ^ (char.codePointAt(0) as number), 0x01000193) >>> 0;
  }
  return hash;
}
