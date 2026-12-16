import type { CreatureRef } from '../../../src/application/ai/dossierPrompt';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { id, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';

export const CREATURES: readonly CreatureRef[] = [
  { name: 'Rata', challengeRating: 0 },
  { name: 'Cangrejo', challengeRating: 0.125 },
  { name: 'Rana gigante', challengeRating: 0.25 },
  { name: 'Cocodrilo', challengeRating: 0.5 },
  { name: 'Lobo', challengeRating: 1 },
  { name: 'Hiena', challengeRating: 1 },
  { name: 'Ogro', challengeRating: 2 },
  { name: 'Saga cetrina', challengeRating: 3 },
  { name: 'Dragón negro adulto', challengeRating: 14 },
];

const PLAYERS = { count: 3, levels: [1, 2, 2] };

export const INPUT = {
  request: 'Una aventura corta de 2 horas en un pantano.',
  tableSettings: DEFAULT_TABLE_SETTINGS,
  players: PLAYERS,
  creatures: CREATURES,
};

/** A dossier that passes the limits and names only creatures of `CREATURES`. */
export const draft = (overrides: Partial<Dossier> = {}): Dossier =>
  makeDossier({
    encounters: [
      {
        id: id(11),
        title: 'Ranas',
        where: 'El pozo',
        foes: '3 × Rana gigante',
        notes: 'Huyen.',
        placeId: null,
        foeList: [],
      },
      {
        id: id(12),
        title: 'El cruce',
        where: 'El río',
        foes: '1 × Cocodrilo; 2 × Rata',
        notes: 'Acechan.',
        placeId: null,
        foeList: [],
      },
      {
        id: id(13),
        title: 'La charla',
        where: 'La choza',
        foes: '',
        notes: 'Sin lucha.',
        placeId: null,
        foeList: [],
      },
    ],
    ...overrides,
  });

/** What a model writes: the JSON of a draft. */
export const asText = (value: unknown): string => JSON.stringify(value);
