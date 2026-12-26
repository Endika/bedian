// Generated from src/domain/board/peoplePortraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const PEOPLE_PORTRAITS = [
  { id: 'gente-alcaldesa', name: 'Alcaldesa' },
  { id: 'gente-anciana', name: 'Anciana' },
  { id: 'gente-anciano', name: 'Anciano' },
  { id: 'gente-bibliotecaria', name: 'Bibliotecaria' },
  { id: 'gente-campesina', name: 'Campesina' },
  { id: 'gente-campesino', name: 'Campesino' },
  { id: 'gente-carpintera', name: 'Carpintera' },
  { id: 'gente-cazador', name: 'Cazador' },
  { id: 'gente-cocinero', name: 'Cocinero' },
  { id: 'gente-curandera', name: 'Curandera' },
  { id: 'gente-dama-noble', name: 'Dama noble' },
  { id: 'gente-herrera', name: 'Herrera' },
  { id: 'gente-juglar', name: 'Juglar' },
  { id: 'gente-ladronzuela', name: 'Ladronzuela' },
  { id: 'gente-marinera', name: 'Marinera' },
  { id: 'gente-mayordomo', name: 'Mayordomo' },
  { id: 'gente-mendigo', name: 'Mendigo' },
  { id: 'gente-mercader', name: 'Mercader' },
  { id: 'gente-minero', name: 'Minero' },
  { id: 'gente-nina', name: 'Niña' },
  { id: 'gente-nino', name: 'Niño' },
  { id: 'gente-pescador', name: 'Pescador' },
  { id: 'gente-senor-noble', name: 'Señor noble' },
  { id: 'gente-tabernera', name: 'Tabernera' },
] as const;

const NAMES: ReadonlySet<unknown> = new Set(PEOPLE_PORTRAITS.map(({ id }) => id));

export const isPeoplePortrait = (name: string): boolean => NAMES.has(name);

export const givenPortraitOf = (portrait: unknown): string | null =>
  NAMES.has(portrait) ? (portrait as string) : null;
