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

export type BarAction = 'open' | 'spend' | 'recover' | 'edit';

/** `place` is 0 to 2. */
export type BarStep = { bar: BarAction; place: number };

export const isBarStep = (step: unknown): step is BarStep =>
  typeof step === 'object' && step !== null && 'bar' in step;

export type BarsCommand = { kind: 'bars'; bars: TokenBars; done: string };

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

export const mayAdjustToken = (token: BoardToken, userId: string, isGm: boolean): boolean =>
  isGm || token.ownerId === userId;

export const barsEntry: MenuEntry = stepEntry('bars', 'Barras', 'bars');

export const barsListEntries = (token: BoardToken): MenuEntry[] =>
  token.bars.map((bar, place) =>
    bar
      ? stepEntry(`bar-${place}`, `${bar.name}: ${barText(bar)}`, { bar: 'open', place })
      : stepEntry(`bar-${place}`, `Añadir la barra ${place + 1}`, { bar: 'edit', place }),
  );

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

/** Null when nothing changes or the bar is gone. Spending takes the extra first. */
export function barAmountCommand(
  token: BoardToken,
  step: BarStep,
  typed: { amount: string },
): BarsOutcome | null {
  const bar = token.bars[step.place];
  if (!bar) return null;
  const amount = wholeNumber(typed.amount);
  if (!amount) return invalid(HP_AMOUNT_MESSAGE);
  const next = step.bar === 'spend' ? spendOnBar(bar, amount) : recoverOnBar(bar, amount);
  const bars = withBar(token.bars, step.place, next);
  if (sameBars(bars, token.bars)) return null;
  return {
    kind: 'bars',
    bars,
    done: `«${bar.name}» de ${quoted(token)} queda en ${barText(next)}.`,
  };
}

export type TypedBar = {
  name: string;
  current: string;
  max: string;
  extra: string;
  shown: boolean;
};

/** `key` names the form. */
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

/** Null when nothing changes. An empty `current` is the maximum, an empty extra is none. */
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
  if (!max || current === null || current > max || extra === null) {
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
