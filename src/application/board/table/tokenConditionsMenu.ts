import type { BoardToken } from '../../../domain/board/BoardToken';
import { MAX_EXHAUSTION } from '../../../domain/board/tokenConditions';
import { conditionNamesOf, EXHAUSTION_NAME, TOKEN_CONDITIONS } from './conditionLabels';
import type { MenuEntry, PatchCommand } from './tokenMenu';

export const CONDITIONS_STEP = 'conditions';

export const conditionsEntry: MenuEntry = {
  id: 'conditions',
  label: 'Condiciones',
  command: { kind: 'step', step: CONDITIONS_STEP },
};

export type ConditionsForm = {
  key: string;
  title: string;
  options: readonly { id: string; name: string; checked: boolean }[];
  exhaustion: number;
  levels: readonly { value: number; name: string }[];
};

export type TypedConditions = { ids: readonly string[]; exhaustion: number };

const LEVELS = Array.from({ length: MAX_EXHAUSTION + 1 }, (_, value) => ({
  value,
  name: value === 0 ? `Sin ${EXHAUSTION_NAME.toLowerCase()}` : `${EXHAUSTION_NAME} ${value}`,
}));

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

/** Sent in rules order, as the server keeps them. */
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
