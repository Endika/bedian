// Generated from src/domain/board/peoplePortraits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The stock portraits of ordinary people: the name of the file, without extension, and what it shows. */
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

const NAMES: ReadonlySet<string> = new Set(PEOPLE_PORTRAITS.map(({ id }) => id));

export const isPeoplePortrait = (name: string): boolean => NAMES.has(name);

/** The portrait given to a token when it is of a person; null for any other face, which comes from what the token is made from. */
export const givenPortraitOf = (portrait: string | null): string | null =>
  portrait !== null && isPeoplePortrait(portrait) ? portrait : null;
