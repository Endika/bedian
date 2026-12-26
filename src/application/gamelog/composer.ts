import { MESSAGE_STYLES, type MessageStyle } from '../../domain/gamelog/message';
import { STYLE_LABELS } from './messages';

export type ComposerMode = MessageStyle | 'roll';

export const COMPOSER_MODES: readonly ComposerMode[] = [...MESSAGE_STYLES, 'roll'];

type ModeText = {
  label: string;
  name: string;
};

export const MODE_TEXTS: Readonly<Record<ComposerMode, ModeText>> = {
  action: { label: 'Hace', name: STYLE_LABELS.action },
  speech: { label: 'Dice', name: STYLE_LABELS.speech },
  ooc: { label: 'Aparte', name: STYLE_LABELS.ooc },
  roll: { label: 'Tirar', name: 'Hacer una tirada de dados' },
};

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

/** `directing`: speaking as the game master. */
export const placeholderOf = (style: MessageStyle, directing: boolean): string =>
  (directing ? DIRECTING : PLACEHOLDERS)[style];

const KEYS_HINT = 'Intro envía; Mayús + Intro añade una línea';

export const boxTitle = (style: MessageStyle, directing: boolean): string =>
  `${placeholderOf(style, directing)} (${KEYS_HINT})`;

export const isWriting = (mode: ComposerMode): mode is MessageStyle => mode !== 'roll';
