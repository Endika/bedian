import type { BoardToken } from '../../../domain/board/BoardToken';
import {
  barText,
  MAX_BAR_NAME,
  recoverOnBar,
  sameBars,
  spendOnBar,
  type TokenBar,
  type TokenBars,
} from '../../../domain/board/tokenBars';
import { trimSpaces } from '../../../domain/shared/trimSpaces';
import { type AmountForm, HP_AMOUNT_MESSAGE, wholeNumber } from './tokenHp';
import type { MenuEntry, MenuStep } from './tokenMenu';

/** What the menu does with one bar: show what can be done with it, spend from it, recover it, or write it. */
export type BarAction = 'open' | 'spend' | 'recover' | 'edit';

/** The step of the menu that is about the bar in `place`, from 0 to 2. */
export type BarStep = { bar: BarAction; place: number };

export const isBarStep = (step: unknown): step is BarStep =>
  typeof step === 'object' && step !== null && 'bar' in step;

/** What a bar does to a token: the bars it is left with, and what to say of it. */
export type BarsCommand = { kind: 'bars'; bars: TokenBars; done: string };

/** What a typed answer comes to: the change to send, or what to tell the person before asking again. */
export type BarsOutcome = BarsCommand | { kind: 'invalid'; message: string };

export const BAR_NAME_MESSAGE = `Ponle un nombre de 1 a ${MAX_BAR_NAME} letras.`;
export const BAR_NUMBERS_MESSAGE =
  'Escribe un máximo de 1 a 9999, lo que queda de 0 al máximo y un extra de 0 a 9999.';

const SPEND_ASK = 'Cuánto se gasta';
const RECOVER_ASK = 'Cuánto se recupera';

const quoted = (token: BoardToken): string => `«${token.label}»`;

const invalid = (message: string): BarsOutcome => ({ kind: 'invalid', message });

const stepEntry = (id: string, label: string, step: MenuStep): MenuEntry => ({
  id,
  label,
  command: { kind: 'step', step },
});

const withBar = (bars: TokenBars, place: number, bar: TokenBar | null): TokenBars =>
  bars.map((held, at) => (at === place ? bar : held));

/** Whether the person may change the bars of the token: the game master, and whoever carries it. */
export const mayHaveBars = (token: BoardToken, userId: string, isGm: boolean): boolean =>
  isGm || token.ownerId === userId;

/** The entry of the menu that opens the bars of a token. */
export const barsEntry: MenuEntry = stepEntry('bars', 'Barras', 'bars');

/** One entry for each place: the bar that is in it, which opens what can be done with it, or the way to add one. */
export const barsListEntries = (token: BoardToken): MenuEntry[] =>
  token.bars.map((bar, place) =>
    bar
      ? stepEntry(`bar-${place}`, `${bar.name}: ${barText(bar)}`, { bar: 'open', place })
      : stepEntry(`bar-${place}`, `Añadir la barra ${place + 1}`, { bar: 'edit', place }),
  );

/** What can be done with the bar in a place: spend from it, recover it, write it again or take it away. */
export function barEntries(token: BoardToken, place: number): MenuEntry[] {
  const bar = token.bars[place];
  if (!bar) return [];
  return [
    stepEntry('bar-spend', 'Gastar', { bar: 'spend', place }),
    stepEntry('bar-recover', 'Recuperar', { bar: 'recover', place }),
    stepEntry('bar-edit', 'Editar', { bar: 'edit', place }),
    {
      id: 'bar-clear',
      label: 'Quitar la barra',
      command: {
        kind: 'bars',
        bars: withBar(token.bars, place, null),
        done: `«${bar.name}» ya no es una barra de ${quoted(token)}.`,
      },
    },
  ];
}

/** The form that asks how much to spend from a bar or to recover, or null at any other step. */
export function barAmountFormOf(
  token: BoardToken,
  step: unknown,
  error: string | null,
): AmountForm | null {
  if (!isBarStep(step) || (step.bar !== 'spend' && step.bar !== 'recover')) return null;
  const bar = token.bars[step.place];
  if (!bar) return null;
  return {
    key: `bar-${step.bar}-${step.place}`,
    title: `${bar.name} de ${token.label}`,
    ask: step.bar === 'spend' ? SPEND_ASK : RECOVER_ASK,
    withMax: false,
    amount: '',
    max: '',
    error,
  };
}

/**
 * The bars a token is left with when an amount is spent from one or recovered by it, or null when
 * that changes nothing or the bar is no longer there. Spending takes the extra first.
 */
export function barAmountCommand(
  token: BoardToken,
  step: BarStep,
  typed: { amount: string },
): BarsOutcome | null {
  const bar = token.bars[step.place];
  if (!bar) return null;
  const amount = wholeNumber(typed.amount);
  if (amount === null || amount < 1) return invalid(HP_AMOUNT_MESSAGE);
  const next = step.bar === 'spend' ? spendOnBar(bar, amount) : recoverOnBar(bar, amount);
  const bars = withBar(token.bars, step.place, next);
  if (sameBars(bars, token.bars)) return null;
  return {
    kind: 'bars',
    bars,
    done: `«${bar.name}» de ${quoted(token)} queda en ${barText(next)}.`,
  };
}

/** What the fields of a bar hold as typed, which is text until it is checked. */
export type TypedBar = {
  name: string;
  current: string;
  max: string;
  extra: string;
  shown: boolean;
};

/** The form the menu shows to write a bar: what each field starts with, and what went wrong the last time. */
export type BarForm = TypedBar & { key: string; title: string; ask: string; error: string | null };

export function barFormOf(token: BoardToken, step: unknown, error: string | null): BarForm | null {
  if (!isBarStep(step) || step.bar !== 'edit') return null;
  const bar = token.bars[step.place];
  const typed: TypedBar = bar
    ? {
        name: bar.name,
        current: String(bar.current),
        max: String(bar.max),
        extra: String(bar.extra),
        shown: bar.shown,
      }
    : { name: '', current: '', max: '', extra: '', shown: false };
  return {
    key: `bar-edit-${step.place}`,
    title: `Barra ${step.place + 1} de ${token.label}`,
    ask: `Barra ${step.place + 1}`,
    ...typed,
    error,
  };
}

/**
 * The bars a token is left with when a bar is written, or null when it changes nothing. The name is the
 * one typed, one of 1 to `MAX_BAR_NAME` characters; what is left is the maximum when left empty, and the
 * extra is none.
 */
export function barEditCommand(
  token: BoardToken,
  step: BarStep,
  typed: TypedBar,
): BarsOutcome | null {
  const name = trimSpaces(typed.name);
  if ([...name].length < 1 || [...name].length > MAX_BAR_NAME) return invalid(BAR_NAME_MESSAGE);
  const max = wholeNumber(typed.max);
  const current = trimSpaces(typed.current) === '' ? max : wholeNumber(typed.current);
  const extra = trimSpaces(typed.extra) === '' ? 0 : wholeNumber(typed.extra);
  if (max === null || max < 1 || current === null || current > max || extra === null) {
    return invalid(BAR_NUMBERS_MESSAGE);
  }
  const bars = withBar(token.bars, step.place, { name, current, max, extra, shown: typed.shown });
  if (sameBars(bars, token.bars)) return null;
  return {
    kind: 'bars',
    bars,
    done: `«${name}» de ${quoted(token)} queda en ${barText({ name, current, max, extra, shown: typed.shown })}.`,
  };
}
