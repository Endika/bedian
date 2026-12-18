import type { BoardToken } from '../../../domain/board/BoardToken';
import { applyHpChange, type HitPoints } from '../../../domain/board/hitPoints';

/** What the game master does to the hit points of a token from its menu. */
export type HpKind = 'damage' | 'heal' | 'set';

export type HpPatchCommand = {
  kind: 'patch';
  patch: { hp: HitPoints | null };
  done: string;
};

/** What a typed answer comes to: the change to send, or what to tell the person before asking again. */
export type HpOutcome = HpPatchCommand | { kind: 'invalid'; message: string };

const HP_ASKS = {
  damage: 'Daño recibido',
  heal: 'Puntos recuperados',
  set: 'PG actuales',
} as const satisfies Record<HpKind, string>;

export const HP_MAX_ASK = 'PG máximos';

export const HP_AMOUNT_MESSAGE = 'Escribe un número entero de 1 en adelante.';
export const HP_SET_MESSAGE = 'Escribe PG actuales de 0 al máximo, y un máximo de 1 a 9999.';
export const HP_CURRENT_MESSAGE = 'Escribe PG actuales de 0 al máximo.';

/** The hit points of a token, whole, or null when it has none to count. */
export const hitPointsOf = (token: BoardToken): HitPoints | null =>
  token.hpCurrent === null || token.hpMax === null
    ? null
    : { current: token.hpCurrent, max: token.hpMax };

/** A token that stands for a character has the hit points of its sheet: only what is left is the menu's to change. */
export const keepsMaximum = (token: BoardToken): boolean => token.characterId !== null;

/** Whether the menu asks for hit points at this step. */
export const asksHp = (step: unknown): step is { hp: HpKind } =>
  typeof step === 'object' && step !== null && 'hp' in step;

/** A whole number as typed, with no sign, no decimals and no more than four digits; null for anything else. */
export const wholeNumber = (typed: string): number | null => {
  const text = typed.trim();
  return /^\d{1,4}$/.test(text) ? Number(text) : null;
};

/**
 * The form the menu shows to ask for a number or two, for hit points or for a bar: what it asks for and
 * what it starts with. `key` says which form it is, so that the menu starts the fields over when it changes.
 */
export type AmountForm = {
  key: string;
  /** The name of the form, for those who cannot see what it is of. */
  title: string;
  ask: string;
  /** Whether it asks for the maximum too: a character has the one of its sheet. */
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
 * The change that what was typed makes to the hit points of a token, or null when it leaves them as
 * they are. Damage and healing are for a token that has some; setting gives them to a token that has
 * none, and for a character keeps the maximum of its sheet.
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

/** Takes the hit points off a token that is no character, so that it stops counting them. */
export const clearHpCommand = (token: BoardToken): HpPatchCommand => ({
  kind: 'patch',
  patch: { hp: null },
  done: `${quoted(token)} deja de llevar la cuenta de sus PG.`,
});
