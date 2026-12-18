import type { BoardToken } from '../../../domain/board/BoardToken';
import { isHexColor } from '../../../domain/shared/hexColor';
import type { MenuEntry } from './tokenMenu';

/** What the border does to a token: the colour it is left with, null for the one of its side, and what to say of it. */
export type BorderCommand = { kind: 'border'; color: string | null; done: string };

/** The step of the menu where the colour of the border is chosen. */
export const BORDER_STEP = 'border';

/** The entry of the menu that opens the choice of the colour of the border. */
export const borderEntry: MenuEntry = {
  id: 'border',
  label: 'Color del borde',
  command: { kind: 'step', step: BORDER_STEP },
};

/** What the colour picker holds when the token has no colour of its own and nothing is chosen yet. */
export const NEUTRAL_BORDER = '#808080';

/** The form that asks the colour of the border: the colour the token has, or null while it wears its side's. */
export type BorderForm = { key: string; title: string; ask: string; current: string | null };

/** The form of the border colour, or null at any other step. */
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
 * The change that a chosen colour makes, or null when the token has it already. Null as the colour gives the
 * token the colour of its side back; anything that is no lowercase `#rrggbb` is not a colour the database takes.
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
