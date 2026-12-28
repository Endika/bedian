import type { BoardToken } from '../../../domain/board/BoardToken';
import {
  CONCENTRATING,
  INNATE_SORCERY,
  RAGING,
  SURRENDERED,
} from '../../../domain/board/tokenConditions';
import { statusOf } from '../../../domain/board/vitalStatus';

export const CONDITION_IDS: readonly { id: string; name: string; code: string }[] = [
  { id: 'grappled', name: 'Agarrado', code: 'Ag' },
  { id: 'restrained', name: 'Apresado', code: 'Ap' },
  { id: 'frightened', name: 'Asustado', code: 'As' },
  { id: 'stunned', name: 'Aturdido', code: 'At' },
  { id: 'blinded', name: 'Cegado', code: 'Ce' },
  { id: 'prone', name: 'Derribado', code: 'De' },
  { id: 'deafened', name: 'Ensordecido', code: 'Es' },
  { id: 'poisoned', name: 'Envenenado', code: 'Ev' },
  { id: 'charmed', name: 'Hechizado', code: 'He' },
  { id: 'incapacitated', name: 'Incapacitado', code: 'Ic' },
  { id: 'unconscious', name: 'Inconsciente', code: 'In' },
  { id: 'invisible', name: 'Invisible', code: 'Iv' },
  { id: 'paralyzed', name: 'Paralizado', code: 'Pa' },
  { id: 'petrified', name: 'Petrificado', code: 'Pe' },
];

export const TOKEN_CONDITIONS: typeof CONDITION_IDS = [
  ...CONDITION_IDS,
  { id: SURRENDERED, name: 'Rendido', code: 'Re' },
  { id: RAGING, name: 'En furia', code: 'Fu' },
  { id: INNATE_SORCERY, name: 'Hechicería innata', code: 'Hi' },
  { id: CONCENTRATING, name: 'Concentración', code: 'Co' },
];

export const EXHAUSTION_NAME = 'Cansancio';

type Carried = { conditions: readonly string[]; exhaustion: number };

export type Badge = { name: string; code: string };

/** In rules order, then exhaustion; an unknown condition shows as its id. */
export function badgesOf({ conditions, exhaustion }: Carried): Badge[] {
  const named = TOKEN_CONDITIONS.filter(({ id }) => conditions.includes(id));
  const unknown = conditions.filter((id) => !TOKEN_CONDITIONS.some((known) => known.id === id));
  return [
    ...named,
    ...unknown.map((id) => ({ name: id, code: id.slice(0, 2) })),
    ...(exhaustion === 0
      ? []
      : [{ name: `${EXHAUSTION_NAME} ${exhaustion}`, code: `C${exhaustion}` }]),
  ];
}

const DEAD: Badge = { name: 'Muerto', code: '†' };

/** A dead character shows only that. */
export const badgesOfToken = (token: BoardToken): Badge[] =>
  statusOf(token) === 'dead' ? [DEAD] : badgesOf(token);

export const conditionNamesOf = (carried: Carried): string[] =>
  badgesOf(carried).map(({ name }) => name);
