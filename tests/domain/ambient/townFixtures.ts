import { type Town, type Townsperson, townspersonId } from '../../../src/domain/ambient/Town';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const personId = (n: number): string => townspersonId(uuid(n));

export const neighbour = (n: number, over: Partial<Townsperson> = {}): Townsperson => ({
  id: personId(n),
  name: `Vecino ${n}`,
  role: 'Herrera',
  portrait: null,
  profile: 'Canta mientras trabaja.',
  moves: 'stroll',
  lines: ['Buenos días.'],
  ...over,
});

export const MAREA = neighbour(1, {
  name: 'Marea',
  role: 'Pescadera',
  portrait: 'gente-pescador',
  profile: 'Regatea por deporte.',
  moves: 'stay',
  lines: ['¡Trucha fresca!', 'Mirar es gratis.'],
});

export const ODO = neighbour(2, {
  name: 'Odo',
  role: 'Mozo de cuadra',
  profile: 'Sueña con ver el mar.',
  lines: ['Algún día me iré.'],
});

/** A place with two people who talk to each other. */
export const TOWN: Town = {
  people: [MAREA, ODO],
  talks: [
    [
      { who: ODO.id, text: '¿Me guardas la cabeza?' },
      { who: MAREA.id, text: 'Si barres el puesto.' },
    ],
  ],
};
