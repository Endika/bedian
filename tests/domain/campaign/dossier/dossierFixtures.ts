import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';

export const id = (n: number): string => `d0551e00-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A whole dossier with one item in every section. */
export const makeDossier = (overrides: Partial<Dossier> = {}): Dossier => ({
  title: 'La mina perdida',
  premise: 'Una mina sellada hace cien años.',
  hook: 'Un minero llama a la puerta.',
  scenes: [
    {
      id: id(1),
      title: 'La entrada',
      summary: 'Un portón podrido.',
      placeIds: [],
      npcIds: [],
      treasureIds: [],
    },
  ],
  places: [
    { id: id(2), name: 'El pozo', description: 'Hondo.', secret: 'Hay un pasaje.', mapId: null },
  ],
  npcs: [
    {
      id: id(3),
      name: 'Marta',
      role: 'Capataz',
      personality: 'Seca',
      goal: 'Callar',
      secret: 'Cerró la mina.',
    },
  ],
  encounters: [
    {
      id: id(4),
      title: 'Ratas',
      foes: '3 ratas gigantes',
      notes: 'Huyen.',
      placeId: null,
      foeList: [],
    },
  ],
  treasures: [{ id: id(5), name: 'Pico de plata', where: 'Bajo el altar', notes: 'Brilla.' }],
  secrets: [{ id: id(6), text: 'Marta lo sabe todo.', revealWhen: 'Si la presionan.' }],
  ...overrides,
});

/** The dossier of the fixtures with every link filled in. */
export const makeLinkedDossier = (): Dossier => {
  const base = makeDossier();
  return makeDossier({
    scenes: [
      {
        ...base.scenes[0]!,
        placeIds: [base.places[0]!.id],
        npcIds: [base.npcs[0]!.id],
        treasureIds: [base.treasures[0]!.id],
      },
    ],
    places: [{ ...base.places[0]!, mapId: id(90) }],
    encounters: [
      {
        ...base.encounters[0]!,
        placeId: base.places[0]!.id,
        foeList: [{ monsterId: 'giant-rat', count: 3 }],
      },
    ],
  });
};

/** The same dossier as plain JSON, to be changed before parsing. */
export const asJson = (dossier: Dossier = makeDossier()): Record<string, unknown> =>
  JSON.parse(JSON.stringify(dossier));
