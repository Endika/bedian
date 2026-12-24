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
  ooc: { label: 'Aparte', name: STYLE_LABELS.ooc },
  roll: { label: 'Tirar', name: 'Hacer una tirada de dados' },
};

/** What the empty box suggests to whoever plays a character. */
const PLACEHOLDERS: Readonly<Record<MessageStyle, string>> = {
  action: 'Qué hace tu personaje…',
  speech: 'Qué dice tu personaje…',
  ooc: 'Lo fuera de personaje no cuenta como acción',
};

const DIRECTING: Readonly<Record<MessageStyle, string>> = {
  ...PLACEHOLDERS,
  action: 'Qué ocurre en la escena…',
  speech: 'Qué le dices al grupo…',
};

/** What the empty box suggests for a kind of message; `directing` is a person who speaks as the game master. */
export const placeholderOf = (style: MessageStyle, directing: boolean): string =>
  (directing ? DIRECTING : PLACEHOLDERS)[style];

const KEYS_HINT = 'Intro envía; Mayús + Intro añade una línea';

/** What shows when the pointer rests on the box: the placeholder and how to send. */
export const boxTitle = (style: MessageStyle, directing: boolean): string =>
  `${placeholderOf(style, directing)} (${KEYS_HINT})`;

/** Whether the mode writes a message, as opposed to rolling. */
export const isWriting = (mode: ComposerMode): mode is MessageStyle => mode !== 'roll';
