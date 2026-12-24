import type { BoardToken } from '../../../domain/board/BoardToken';
import { MAX_EXHAUSTION } from '../../../domain/board/tokenConditions';
import { conditionNamesOf, EXHAUSTION_NAME, TOKEN_CONDITIONS } from './conditionLabels';
import type { MenuEntry, PatchCommand } from './tokenMenu';

/** The step of the menu where the conditions and the exhaustion of a token are set. */
export const CONDITIONS_STEP = 'conditions';

/** The entry of the menu that opens the conditions of a token. */
export const conditionsEntry: MenuEntry = {
  id: 'conditions',
  label: 'Condiciones',
  command: { kind: 'step', step: CONDITIONS_STEP },
};

/** What the conditions form asks: a box for each condition, ticked when the token has it, and the level of exhaustion. */
export type ConditionsForm = {
  key: string;
  /** The name of the form, for those who cannot see what it is of. */
  title: string;
  options: readonly { id: string; name: string; checked: boolean }[];
  exhaustion: number;
  /** The levels of exhaustion to choose from, none to the most. */
  levels: readonly { value: number; name: string }[];
};

/** What the form holds when it is sent: the ids of the conditions ticked and the level chosen. */
export type TypedConditions = { ids: readonly string[]; exhaustion: number };

const LEVELS = Array.from({ length: MAX_EXHAUSTION + 1 }, (_, value) => ({
  value,
  name: value === 0 ? `Sin ${EXHAUSTION_NAME.toLowerCase()}` : `${EXHAUSTION_NAME} ${value}`,
}));

/** The form of the conditions of `token`, or null at any other step. */
export const conditionsFormOf = (token: BoardToken, step: unknown): ConditionsForm | null =>
  step === CONDITIONS_STEP
    ? {
        key: `conditions-${token.id}`,
        title: `Condiciones de ${token.label}`,
        options: TOKEN_CONDITIONS.map(({ id, name }) => ({
          id,
          name,
          checked: token.conditions.includes(id),
        })),
        exhaustion: token.exhaustion,
        levels: LEVELS,
      }
    : null;

/**
 * The change that what the form holds makes, or null when the token has those already. The server keeps
 * the conditions in the order of the rules, so they are sent in it.
 */
export function conditionsCommand(token: BoardToken, typed: TypedConditions): PatchCommand | null {
  const conditions = TOKEN_CONDITIONS.filter(({ id }) => typed.ids.includes(id)).map(
    ({ id }) => id,
  );
  if (
    typed.exhaustion === token.exhaustion &&
    conditions.length === token.conditions.length &&
    conditions.every((id) => token.conditions.includes(id))
  ) {
    return null;
  }
  const names = conditionNamesOf({ conditions, exhaustion: typed.exhaustion });
  return {
    kind: 'patch',
    patch: { conditions, exhaustion: typed.exhaustion },
    done:
      names.length === 0
        ? `La ficha «${token.label}» se queda sin condiciones.`
        : `La ficha «${token.label}» tiene ahora: ${names.join(', ')}.`,
  };
}
