import type { BoardToken } from '../../../domain/board/BoardToken';
import { applyHpChange, type HitPoints } from '../../../domain/board/hitPoints';

export type HpKind = 'damage' | 'heal' | 'set';

export type HpPatchCommand = {
  kind: 'patch';
  patch: { hp: HitPoints | null };
  done: string;
};

export type HpOutcome = HpPatchCommand | { kind: 'invalid'; message: string };

const HP_ASKS = {
  damage: 'Daño recibido',
  heal: 'Puntos recuperados',
  set: 'PG actuales',
} as const satisfies Record<HpKind, string>;

export const HP_MAX_ASK = 'PG máximos';

export const HP_AMOUNT_MESSAGE = 'Escribe un número entero de 1 en adelante.';
const HP_SET_MESSAGE = 'Escribe PG actuales de 0 al máximo, y un máximo de 1 a 9999.';
export const HP_CURRENT_MESSAGE = 'Escribe PG actuales de 0 al máximo.';

export const hitPointsOf = (token: BoardToken): HitPoints | null =>
  token.hpCurrent === null || token.hpMax === null
    ? null
    : { current: token.hpCurrent, max: token.hpMax };

/** Only `current` is the menu's to change for a character. */
export const keepsMaximum = (token: BoardToken): boolean => token.characterId !== null;

export const asksHp = (step: unknown): step is { hp: HpKind } =>
  typeof step === 'object' && step !== null && 'hp' in step;

/** No sign or decimals, at most four digits. */
export const wholeNumber = (typed: string): number | null => {
  const text = typed.trim();
  return /^\d{1,4}$/.test(text) ? Number(text) : null;
};

/** `key` says which form it is, so the menu resets the fields when it changes. */
export type AmountForm = {
  key: string;
  title: string;
  ask: string;
  /** A character takes its maximum from the sheet. */
  withMax: boolean;
  amount: string;
  max: string;
  error: string | null;
};

export function hpFormOf(
  token: BoardToken,
  step: unknown,
  error: string | null,
): AmountForm | null {
  if (!asksHp(step)) return null;
  const held = hitPointsOf(token);
  const kind = step.hp;
  return {
    key: `hp-${kind}`,
    title: `Puntos de golpe de ${token.label}`,
    ask: HP_ASKS[kind],
    withMax: kind === 'set' && !keepsMaximum(token),
    amount: kind === 'set' ? String(held?.current ?? '') : '',
    max: String(held?.max ?? ''),
    error,
  };
}

const quoted = (token: BoardToken): string => `«${token.label}»`;

const invalid = (message: string): HpOutcome => ({ kind: 'invalid', message });

const settled = (token: BoardToken, next: HitPoints, done: string): HpPatchCommand => ({
  kind: 'patch',
  patch: { hp: next },
  done: `${quoted(token)} ${done}`,
});

/**
 * Damage and healing need hit points; setting gives them. A character keeps its sheet's maximum.
 */
export function hpCommand(
  token: BoardToken,
  kind: HpKind,
  typed: { amount: string; max: string },
): HpOutcome | null {
  const held = hitPointsOf(token);
  const amount = wholeNumber(typed.amount);
  if (kind === 'set') {
    const max = keepsMaximum(token) ? (held?.max ?? null) : wholeNumber(typed.max);
    const next = applyHpChange(held, { kind, current: amount, max });
    if (next === null) return invalid(keepsMaximum(token) ? HP_CURRENT_MESSAGE : HP_SET_MESSAGE);
    if (held?.current === next.current && held.max === next.max) return null;
    return settled(token, next, `queda con ${next.current} de ${next.max} PG.`);
  }
  const next = applyHpChange(held, { kind, amount });
  if (next === null) return invalid(HP_AMOUNT_MESSAGE);
  if (next.current === (held as HitPoints).current) return null;
  return settled(
    token,
    next,
    kind === 'damage'
      ? `recibe ${amount} de daño y ${next.current === 0 ? 'cae a 0 PG' : `se queda con ${next.current} de ${next.max} PG`}.`
      : `recupera ${amount} PG y tiene ${next.current} de ${next.max}.`,
  );
}

export const clearHpCommand = (token: BoardToken): HpPatchCommand => ({
  kind: 'patch',
  patch: { hp: null },
  done: `${quoted(token)} deja de llevar la cuenta de sus PG.`,
});
