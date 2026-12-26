import type { BoardToken } from '../../../domain/board/BoardToken';
import { CONCENTRATING, RAGING, SURRENDERED } from '../../../domain/board/tokenConditions';
import { statusOf } from '../../../domain/board/vitalStatus';

/** The conditions of the rules, in their order, each with its name and the short code its badge shows. */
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

/** Everything a token may carry: the conditions of the rules, the surrender, the rage and the concentration. */
export const TOKEN_CONDITIONS: typeof CONDITION_IDS = [
  ...CONDITION_IDS,
  { id: SURRENDERED, name: 'Rendido', code: 'Re' },
  { id: RAGING, name: 'En furia', code: 'Fu' },
  { id: CONCENTRATING, name: 'Concentración', code: 'Co' },
];

export const EXHAUSTION_NAME = 'Cansancio';

/** What a token carries of the conditions, as far as they are read: the ids and the level of exhaustion. */
type Carried = { conditions: readonly string[]; exhaustion: number };

/** One badge: the name of what it stands for, as it reads aloud, and its short code. */
export type Badge = { name: string; code: string };

/** The badges of what a token carries, the conditions in the order of the rules and then the exhaustion; a condition the table does not know shows as its id. */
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

/** The badges of a token as it stands: a dead character shows only that, whatever it carried when it died. */
export const badgesOfToken = (token: BoardToken): Badge[] =>
  statusOf(token) === 'dead' ? [DEAD] : badgesOf(token);

/** The names of what a token carries, as they read aloud. */
export const conditionNamesOf = (carried: Carried): string[] =>
  badgesOf(carried).map(({ name }) => name);
