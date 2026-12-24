// Generated from src/domain/mechanics/abilityNames.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What the table calls each ability. */
export const ABILITY_NAMES = {
  str: 'Fuerza',
  dex: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  wis: 'Sabiduría',
  cha: 'Carisma',
} as const;

/** The name of an ability, or its id when it is none of the six. */
export const abilityName = (id: string): string =>
  Object.hasOwn(ABILITY_NAMES, id) ? ABILITY_NAMES[id as keyof typeof ABILITY_NAMES] : id;
