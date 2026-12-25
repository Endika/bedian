import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createChatDraftStore } from '../../application/gamelog/chatDraft';
import {
  boxTitle,
  COMPOSER_MODES,
  isWriting,
  MODE_TEXTS,
  placeholderOf,
} from '../../application/gamelog/composer';
import { speakerChoice } from '../../application/gamelog/speakerChoice';
import { browserStorage } from '../../application/shared/storage';
import type { BoardToken } from '../../domain/board/BoardToken';
import {
  cleanMessageText,
  MAX_MESSAGE_LENGTH,
  type MessageStyle,
} from '../../domain/gamelog/message';
import { Icon } from '../layout/icons';
import type { GameLogView } from './useGameLog';

const WAIT_PLACEHOLDER = 'Espera un momento…';

type Props = {
  campaignId: string;
  log: Pick<GameLogView, 'say' | 'sendError'>;
  userId: string;
  isGm: boolean;
  /** The AI is the game master of the table. */
  aiRuns: boolean;
  queued: boolean;
  /** What the table waits for, and nobody writes meanwhile, or null. */
  thinking: string | null;
  tokens: readonly Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'characterId' | 'label'>[];
  selectedId: string | null;
  /** The tokens of the turn of a combat, or none out of one. */
  turnOf: readonly string[];
  /** The characters the AI plays. */
  companions: readonly string[];
  /** Whether the dice are out in place of the box. */
  rolling: boolean;
  onRolling(rolling: boolean): void;
  newKey(): string;
};

/** What is being said and through whom: the same message asked again keeps the key of its first try. */
type Message = { style: MessageStyle; text: string; tokenId: string | null };

const sameMessage = (one: Message, other: Message): boolean =>
  one.style === other.style && one.text === other.text && one.tokenId === other.tokenId;

/** Where the person writes: what kind of thing they say, who says it and the text, kept as a draft until it is sent. */
export function Composer({
  campaignId,
  log,
  userId,
  isGm,
  aiRuns,
  queued,
  thinking,
  tokens,
  selectedId,
  turnOf,
  companions,
  rolling,
  onRolling,
  newKey,
}: Props) {
  const drafts = useMemo(
    () => createChatDraftStore(browserStorage(), userId, campaignId),
    [userId, campaignId],
  );
  const [{ style, text }, setDraft] = useState(() => drafts.load());
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const tried = useRef<{ message: Message; key: string } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setDraft(drafts.load()), [drafts]);

  // Whoever was picked speaks until the turn is another's.
  const turnKey = turnOf.join();
  useEffect(() => setPicked(undefined), [turnKey]);

  // The box is one line until the text needs more; the style caps it at about four.
  useEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [text, rolling]);

  const choice =
    style === 'ooc'
      ? null
      : speakerChoice(tokens, { userId, isGm, aiRuns, turnOf, companions }, picked, selectedId);
  const directing = isGm && !aiRuns && !choice?.current;
  const clean = cleanMessageText(text);

  const change = (next: { style?: MessageStyle; text?: string }) => {
    const draft = { style, text, ...next };
    setDraft(draft);
    drafts.save(draft);
  };

  const send = async (event: Event) => {
    event.preventDefault();
    if (busy || thinking !== null || clean === null) return;
    const message = { style, text: clean, tokenId: choice?.current ?? null };
    const before = tried.current;
    const key = before && sameMessage(before.message, message) ? before.key : newKey();
    tried.current = { message, key };
    setBusy(true);
    const sent = await log.say({
      requestKey: key,
      style,
      text: clean,
      ...(message.tokenId && { tokenId: message.tokenId }),
    });
    setBusy(false);
    if (sent) {
      tried.current = null;
      change({ text: '' });
    }
    field.current?.focus();
  };

  return (
    <form class="chat-form" onSubmit={send}>
      <div class="chat-how">
        <fieldset class="chat-modes">
          <legend class="visually-hidden">Qué quieres hacer</legend>
          {COMPOSER_MODES.map((option) => (
            <label key={option} class="chat-mode" title={MODE_TEXTS[option].name}>
              <input
                type="radio"
                class="visually-hidden"
                name={`chat-style-${campaignId}`}
                value={option}
                aria-label={MODE_TEXTS[option].name}
                checked={option === (rolling ? 'roll' : style)}
                onChange={() => {
                  onRolling(!isWriting(option));
                  if (isWriting(option)) change({ style: option });
                }}
              />
              <span aria-hidden="true">{MODE_TEXTS[option].label}</span>
            </label>
          ))}
        </fieldset>
        {rolling || !choice || choice.voices.length < 2 ? null : (
          <label class="chat-speaker">
            <span class="visually-hidden">Habla:</span>
            <select
              value={choice.current ?? ''}
              aria-label="Quién habla"
              onChange={(event) => setPicked(event.currentTarget.value || null)}
            >
              {choice.voices.map((voice) => (
                <option key={voice.id ?? ''} value={voice.id ?? ''}>
                  {voice.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {thinking === null ? null : (
        <p class="chat-thinking" aria-hidden="true">
          <span class="chat-thinking-dots">
            <span />
            <span />
            <span />
          </span>
          {thinking.replace('…', '')}
        </p>
      )}
      {queued && thinking === null ? (
        <p class="chat-note" role="status">
          Se tendrá en cuenta en la próxima respuesta del máster
        </p>
      ) : null}
      {log.sendError ? (
        <p class="form-error" role="alert">
          {log.sendError}
        </p>
      ) : null}
      {rolling ? null : (
        <div class="chat-compose">
          <textarea
            id={`chat-text-${campaignId}`}
            ref={field}
            value={text}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            aria-label="Tu mensaje"
            readOnly={thinking !== null}
            placeholder={thinking === null ? placeholderOf(style, directing) : WAIT_PLACEHOLDER}
            title={boxTitle(style, directing)}
            onInput={(event) => change({ text: event.currentTarget.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) send(event);
            }}
          />
          <button
            class="button chat-send"
            type="submit"
            aria-label="Enviar"
            title="Enviar"
            disabled={busy || thinking !== null || clean === null}
          >
            <Icon name="send" size={20} />
          </button>
        </div>
      )}
    </form>
  );
}
