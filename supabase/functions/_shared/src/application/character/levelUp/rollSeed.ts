// Generated from src/application/character/levelUp/rollSeed.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Same character and level, same roll: going back or reloading cannot buy another throw. */
export function hitPointSeed(characterId: string, levelReached: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${characterId}:${levelReached}`) {
    hash = Math.imul(hash ^ (char.codePointAt(0) as number), 0x01000193) >>> 0;
  }
  return hash;
}
