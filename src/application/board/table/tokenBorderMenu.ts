import type { BoardToken } from '../../../domain/board/BoardToken';
import { isHexColor } from '../../../domain/shared/hexColor';
import type { MenuEntry } from './tokenMenu';

export type BorderCommand = { kind: 'border'; color: string | null; done: string };

export const BORDER_STEP = 'border';

export const borderEntry: MenuEntry = {
  id: 'border',
  label: 'Color del borde',
  command: { kind: 'step', step: BORDER_STEP },
};

export const NEUTRAL_BORDER = '#808080';

export type BorderForm = { key: string; title: string; ask: string; current: string | null };

export const borderFormOf = (token: BoardToken, step: unknown): BorderForm | null =>
  step === BORDER_STEP
    ? {
        key: `border-${token.id}`,
        title: `Borde de ${token.label}`,
        ask: 'Color del borde',
        current: token.borderColor,
      }
    : null;

/**
 * Null when unchanged or not a lowercase `#rrggbb`, which the database refuses. A null colour is
 * the side's.
 */
export function borderCommand(token: BoardToken, color: string | null): BorderCommand | null {
  if (color !== null && !isHexColor(color)) return null;
  if (color === token.borderColor) return null;
  return {
    kind: 'border',
    color,
    done:
      color === null
        ? `La ficha «${token.label}» vuelve al color de su bando.`
        : `La ficha «${token.label}» tiene el borde de otro color.`,
  };
}
