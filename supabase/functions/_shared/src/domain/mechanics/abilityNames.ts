// Generated from src/domain/mechanics/abilityNames.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const ABILITY_NAMES = {
  str: 'Fuerza',
  dex: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  wis: 'Sabiduría',
  cha: 'Carisma',
} as const;

export const abilityName = (id: string): string =>
  Object.hasOwn(ABILITY_NAMES, id) ? ABILITY_NAMES[id as keyof typeof ABILITY_NAMES] : id;
