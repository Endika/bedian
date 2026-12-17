import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { THINKING_MESSAGE } from '../../application/ai/copilotMessages';
import type { PublishedNarration } from '../../application/ai/proposals';
import { createChatDraftStore } from '../../application/gamelog/chatDraft';
import {
  type ChatLine,
  type Opened,
  portraitInitial,
  toChatLines,
} from '../../application/gamelog/chatLines';
import {
  boxTitle,
  COMPOSER_MODES,
  isWriting,
  MODE_TEXTS,
  PLACEHOLDERS,
} from '../../application/gamelog/composer';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { toTimeline } from '../../application/gamelog/timeline';
import { browserStorage } from '../../application/shared/storage';
import {
  cleanMessageText,
  MAX_MESSAGE_LENGTH,
  type MessageStyle,
} from '../../domain/gamelog/message';
import { FAILURE_LABEL, SUCCESS_LABEL } from '../dice/verdicts';
import { Icon } from '../layout/icons';
import { useServices } from '../services/ServicesProvider';
import type { GameLogView } from './useGameLog';
import './chat.css';

type Props = {
  campaignId: string;
  /** The record the chat shows and writes to, held by the table. */
  log: GameLogView;
  userId: string;
  /** The name to show for whoever wrote or did something. */
  whoOf: (actor: GameActor) => string;
  /** Whether the round is past the players: what is said now waits for the game master's next answer. */
  queued?: boolean;
  /** Whether the chat is on screen: a chat that was hidden goes back to the newest line when it shows. */
  active?: boolean;
  /** Narrations the record does not hold, shown among its lines at the time they were published. */
  narrations?: readonly PublishedNarration[];
  /** Whether the narrator is thinking of an answer. */
  thinking?: boolean;
  /** What the «Tirada» mode shows in place of the box: the dice and their options. */
  rolling?: ComponentChildren;
  /** A fresh key for each message; replaced in tests. */
  newKey?: () => string;
};

const timeOf = (iso: string): string =>
  new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

function Line({ line }: { line: ChatLine }) {
  const portrait = (
    <span class="chat-portrait" aria-hidden="true">
      {portraitInitial(line.who)}
    </span>
  );
  const time = <time dateTime={line.createdAt}>{timeOf(line.createdAt)}</time>;
  switch (line.kind) {
    case 'action':
      return (
        <li class="chat-line chat-action">
          {portrait}
          {time}{' '}
          <em>
            {line.who} {line.text}
          </em>
        </li>
      );
    case 'speech':
      return (
        <li class="chat-line chat-speech">
          {portrait}
          {time} <strong>{line.who}:</strong> «{line.text}»
        </li>
      );
    case 'ooc':
      return (
        <li class="chat-line chat-ooc">
          {portrait}
          {time} <span>(fuera de personaje) </span>
          <strong>{line.who}:</strong> {line.text}
        </li>
      );
    case 'narration':
      return (
        <li class="chat-line chat-narration">
          {time} {line.text}
        </li>
      );
    case 'reveal':
      return (
        <li class="chat-line chat-roll">
          <Icon name="d20" size={16} />
          {time} {line.who} ha revelado una tirada oculta: <strong>{line.total}</strong>.
        </li>
      );
    case 'roll':
      return line.sealed ? (
        <li class="chat-line chat-roll chat-roll-sealed">
          <Icon name="sealed" size={16} />
          {time} {line.who} ha hecho una tirada oculta ({line.spec}
          {line.purpose ? `, ${line.purpose}` : ''}):{' '}
          {line.hidden === 'gm' ? 'solo la ve el máster.' : 'solo la ve quien la ha hecho.'}
        </li>
      ) : (
        <li class="chat-line chat-roll">
          <Icon name="d20" size={16} />
          {time} {line.who} tira {line.spec}
          {line.purpose ? ` (${line.purpose})` : ''}: <strong>{line.total}</strong>
          {line.success === null ? null : (
            <>
              {' '}
              <span class="roll-badge" data-ok={line.success ? 'true' : 'false'}>
                {line.success ? SUCCESS_LABEL : FAILURE_LABEL}
              </span>
            </>
          )}
          {line.revealedBy ? ` (el máster, ${line.revealedBy}, la ha revelado)` : ''}
          {line.private ? ' (solo la ves tú)' : ''}
        </li>
      );
  }
}

/** The chat of the table: what each person does, says or comments, and the rolls, in order. */
export function ChatPanel({
  campaignId,
  log,
  userId,
  whoOf,
  queued = false,
  active = true,
  narrations = [],
  thinking = false,
  rolling,
  newKey = () => crypto.randomUUID(),
}: Props) {
  const { dice } = useServices();
  const [secrets, setSecrets] = useState<Readonly<Record<string, Opened>>>({});
  const asked = useRef(new Set<string>());
  const logBox = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const drafts = useMemo(
    () => createChatDraftStore(browserStorage(), userId, campaignId),
    [userId, campaignId],
  );
  const [style, setStyle] = useState<MessageStyle>(() => drafts.load().style);
  const [text, setText] = useState(() => drafts.load().text);
  const [rollMode, setRollMode] = useState(false);
  const mode = rollMode ? 'roll' : style;
  const [busy, setBusy] = useState(false);
  const key = useRef<{ style: MessageStyle; text: string; value: string } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const draft = drafts.load();
    setStyle(draft.style);
    setText(draft.text);
  }, [drafts]);

  const lines = useMemo(
    () => toChatLines(log.events, whoOf, secrets),
    [log.events, whoOf, secrets],
  );
  const timeline = useMemo(() => toTimeline(lines, narrations), [lines, narrations]);

  // A hidden roll this reader may read (the gm for the gm's, the roller for their own) is shown open to them.
  useEffect(() => {
    for (const line of lines) {
      if (line.kind !== 'roll' || !line.sealed || asked.current.has(line.rollId)) continue;
      asked.current.add(line.rollId);
      dice.readSecret(line.rollId).then((read) => {
        if (read.ok && read.value) {
          const { total, success } = read.value.result;
          setSecrets((held) => ({ ...held, [line.rollId]: { total, success } }));
        }
      });
    }
  }, [lines, dice]);

  useEffect(() => {
    const box = logBox.current;
    if (box && atBottom.current) box.scrollTop = box.scrollHeight;
  }, [timeline, active]);

  // The box is one line until the text needs more; the style caps it at about four.
  useEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [text, rollMode]);

  const change = (next: { style?: MessageStyle; text?: string }) => {
    const draft = { style: next.style ?? style, text: next.text ?? text };
    setStyle(draft.style);
    setText(draft.text);
    drafts.save(draft);
  };

  const send = async (event?: Event) => {
    event?.preventDefault();
    const clean = cleanMessageText(text);
    if (busy || clean === null) return;
    const before = key.current;
    const value =
      before && before.style === style && before.text === clean ? before.value : newKey();
    key.current = { style, text: clean, value };
    setBusy(true);
    const sent = await log.say({ requestKey: value, style, text: clean });
    setBusy(false);
    if (sent) {
      key.current = null;
      change({ text: '' });
    }
    field.current?.focus();
  };

  return (
    <section class="section chat-panel" aria-labelledby="chat-title">
      <h2 id="chat-title" class="visually-hidden">
        Conversación de la mesa
      </h2>
      {log.error ? (
        <p class="form-error" role="alert">
          {log.error}
        </p>
      ) : null}
      {log.loadOlder ? (
        <button class="button button-quiet" type="button" onClick={log.loadOlder}>
          Ver mensajes anteriores
        </button>
      ) : null}
      <div
        class="chat-log"
        ref={logBox}
        role="log"
        aria-live={log.loaded ? 'polite' : 'off'}
        aria-relevant="additions"
        aria-label="Mensajes de la mesa"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must be reachable with the keyboard
        tabIndex={0}
        onScroll={(event) => {
          const box = event.currentTarget;
          atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
        }}
      >
        {log.loaded && timeline.length === 0 ? (
          <p class="form-note">Aún no se ha dicho nada en esta mesa.</p>
        ) : null}
        <ol class="chat-list">
          {timeline.map(({ key: id, line }) => (
            <Line key={id} line={line} />
          ))}
        </ol>
      </div>
      {thinking ? (
        <p class="chat-note" role="status">
          {THINKING_MESSAGE}
        </p>
      ) : null}
      <form class="chat-form" onSubmit={send}>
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
                checked={mode === option}
                onChange={() => {
                  setRollMode(!isWriting(option));
                  if (isWriting(option)) change({ style: option });
                }}
              />
              <span aria-hidden="true">{MODE_TEXTS[option].label}</span>
            </label>
          ))}
        </fieldset>
        {queued ? (
          <p class="chat-note" role="status">
            Se tendrá en cuenta en la próxima respuesta del máster
          </p>
        ) : null}
        {log.sendError ? (
          <p class="form-error" role="alert">
            {log.sendError}
          </p>
        ) : null}
        {rollMode ? null : (
          <div class="chat-compose">
            <textarea
              id={`chat-text-${campaignId}`}
              ref={field}
              value={text}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              aria-label="Tu mensaje"
              placeholder={PLACEHOLDERS[style]}
              title={boxTitle(style)}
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
              disabled={busy || cleanMessageText(text) === null}
            >
              <Icon name="send" size={20} />
            </button>
          </div>
        )}
      </form>
      <div class="chat-rolling" data-shown={rollMode}>
        {rolling}
      </div>
    </section>
  );
}
