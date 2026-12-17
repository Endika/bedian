import { MESSAGE_STYLES, type MessageStyle } from '../../domain/gamelog/message';
import { STYLE_LABELS } from './messages';

/** What the composer of the chat is set to: one of the kinds of message, or a roll of dice. */
export type ComposerMode = MessageStyle | 'roll';

export const COMPOSER_MODES: readonly ComposerMode[] = [...MESSAGE_STYLES, 'roll'];

type ModeText = {
  /** What the segmented button shows. */
  label: string;
  /** What the button means, for those who cannot see its place in the row. */
  name: string;
};

export const MODE_TEXTS: Readonly<Record<ComposerMode, ModeText>> = {
  action: { label: 'Hace', name: STYLE_LABELS.action },
  speech: { label: 'Dice', name: STYLE_LABELS.speech },
  ooc: { label: 'Fuera de personaje', name: STYLE_LABELS.ooc },
  roll: { label: 'Tirada', name: 'Hacer una tirada de dados' },
};

/** What the empty box suggests for each kind of message. */
export const PLACEHOLDERS: Readonly<Record<MessageStyle, string>> = {
  action: 'Qué hace tu personaje…',
  speech: 'Qué dice tu personaje…',
  ooc: 'Lo fuera de personaje no cuenta como acción',
};

const KEYS_HINT = 'Intro envía; Mayús + Intro añade una línea';

/** What shows when the pointer rests on the box: the placeholder and how to send. */
export const boxTitle = (style: MessageStyle): string => `${PLACEHOLDERS[style]} (${KEYS_HINT})`;

/** Whether the mode writes a message, as opposed to rolling. */
export const isWriting = (mode: ComposerMode): mode is MessageStyle => mode !== 'roll';
