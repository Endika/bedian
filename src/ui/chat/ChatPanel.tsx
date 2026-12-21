import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, type PortraitFace } from '../../application/assets/portraitFace';
import { createChatDraftStore } from '../../application/gamelog/chatDraft';
import {
  type ChatLine,
  type Opened,
  portraitOf,
  toChatLines,
} from '../../application/gamelog/chatLines';
import {
  boxTitle,
  COMPOSER_MODES,
  isWriting,
  MODE_TEXTS,
  PLACEHOLDERS,
} from '../../application/gamelog/composer';
import { fullStamp, sessionLabel, withDays } from '../../application/gamelog/days';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { gmModeLabel } from '../../application/gamelog/modeLabel';
import { speakerChoice } from '../../application/gamelog/speakerChoice';
import { toTimeline } from '../../application/gamelog/timeline';
import { restSeparator } from '../../application/rest/restTexts';
import { browserStorage } from '../../application/shared/storage';
import type { Speakers } from '../../application/table/speakers';
import type { BoardToken } from '../../domain/board/BoardToken';
import {
  cleanMessageText,
  MAX_MESSAGE_LENGTH,
  type MessageStyle,
} from '../../domain/gamelog/message';
import { usePortraits } from '../board/usePortraits';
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
  /** What the «Tirada» mode shows in place of the box: the dice and their options. */
  rolling?: ComponentChildren;
  /** The tokens of the board on screen: who the viewer may speak as, and what a line said through one is called. */
  tokens?: readonly (Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'label'> & PortraitFace)[];
  /** Whether the viewer is the game master, who may speak through any party token. */
  isGm?: boolean;
  /** The token the viewer has selected on the board, which speaks unless another is picked. */
  selectedId?: string | null;
  /** The colour of each speaker, and which lines are the viewer's own. */
  speakers: Speakers;
  /** Whether the viewer is the game master looking from the master's place, who then reads the true combat lines. */
  asGm?: boolean;
  /** The moment the day separators count from; replaced in tests. */
  now?: () => Date;
  /** A fresh key for each message; replaced in tests. */
  newKey?: () => string;
};

const currentTime = () => new Date();

const timeOf = (iso: string): string =>
  new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

type LineProps = {
  line: ChatLine;
  speakers: Speakers;
  now: () => Date;
  /** The picture of whoever speaks, when the line was said through a token that has one. */
  face?: HTMLImageElement | undefined;
};

function Line({ line, speakers, now, face }: LineProps) {
  const look = speakers.ofAuthor(line.by);
  const portrait = (
    <span class="chat-portrait" data-tint={look.tint} aria-hidden="true">
      {face ? <img src={face.src} alt="" /> : portraitOf(line)}
    </span>
  );
  const name = (text: string) => (
    <>
      <strong class="chat-name" data-tint={look.tint}>
        {text}
      </strong>
      {look.you ? <small class="chat-you"> (tú)</small> : null}
    </>
  );
  const time = (
    <time dateTime={line.createdAt} title={fullStamp(line.createdAt)}>
      {timeOf(line.createdAt)}
    </time>
  );
  switch (line.kind) {
    case 'session': {
      const label = sessionLabel(line, now());
      return (
        <li role="none" class="chat-day-item">
          {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of the session */}
          <div class="chat-day chat-session" role="separator" aria-label={label}>
            {label}
          </div>
        </li>
      );
    }
    case 'rest': {
      if (!line.endsDay) {
        return (
          <li role="none" class="chat-day-item">
            <p class="chat-rest">{line.text}</p>
          </li>
        );
      }
      const label = restSeparator(line.day, line.days);
      return (
        <li role="none" class="chat-day-item">
          {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of the day */}
          <div class="chat-day chat-session" role="separator" aria-label={label}>
            {label}
          </div>
          <p class="chat-rest">{line.text}</p>
        </li>
      );
    }
    case 'gm_mode': {
      const label = gmModeLabel(line.mode);
      return (
        <li role="none" class="chat-day-item">
          {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of the change */}
          <div class="chat-day chat-session" role="separator" aria-label={label}>
            {label}
          </div>
        </li>
      );
    }
    case 'action':
      return (
        <li class="chat-line chat-action">
          {portrait}
          {time}{' '}
          <em>
            {name(line.who)} {line.text}
          </em>
        </li>
      );
    case 'speech':
      return (
        <li class="chat-line chat-speech">
          {portrait}
          {time} {name(`${line.who}:`)} «{line.text}»
        </li>
      );
    case 'ooc':
      return (
        <li class="chat-line chat-ooc">
          {portrait}
          {time} <span>(fuera de personaje) </span>
          {name(`${line.who}:`)} {line.text}
        </li>
      );
    case 'narration':
      return (
        <li class="chat-line chat-narration">
          {time} {line.text}
        </li>
      );
    case 'combat':
      return line.subject === 'none' ? (
        <li class="chat-line chat-combat chat-combat-marker">
          {time} <strong>{line.text}</strong>
        </li>
      ) : (
        <li class="chat-line chat-combat">
          {portrait}
          {time} {name(line.who)} {line.text}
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
  rolling,
  tokens = [],
  isGm = false,
  selectedId = null,
  speakers,
  asGm = false,
  now = currentTime,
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
  const [picked, setPicked] = useState<string | null>(null);
  const key = useRef<{
    style: MessageStyle;
    text: string;
    tokenId: string | null;
    value: string;
  } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const draft = drafts.load();
    setStyle(draft.style);
    setText(draft.text);
  }, [drafts]);

  const tokenName = useCallback(
    (id: string) => tokens.find((token) => token.id === id)?.label,
    [tokens],
  );
  const lines = useMemo(
    () => toChatLines(log.events, whoOf, secrets, tokenName, asGm),
    [log.events, whoOf, secrets, tokenName, asGm],
  );
  const choice = speakerChoice(tokens, { userId, isGm }, picked, selectedId);
  const tokenId = style === 'ooc' ? null : (choice?.current ?? null);
  const timeline = useMemo(() => toTimeline(lines), [lines]);
  const items = useMemo(() => withDays(timeline, now()), [timeline, now]);
  const portraits = usePortraits(tokens.map(faceKey));
  const faceOf = ({ by }: ChatLine): HTMLImageElement | undefined => {
    const token = tokens.find(({ id }) => id === by.tokenId);
    const key = token && faceKey(token);
    return key ? portraits.get(key) : undefined;
  };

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
    const same =
      before && before.style === style && before.text === clean && before.tokenId === tokenId;
    const value = same ? before.value : newKey();
    key.current = { style, text: clean, tokenId, value };
    setBusy(true);
    const sent = await log.say({
      requestKey: value,
      style,
      text: clean,
      ...(tokenId ? { tokenId } : {}),
    });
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
          {items.map((item) =>
            item.kind === 'day' ? (
              <li key={item.key} role="none" class="chat-day-item">
                {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of the day */}
                <div
                  class="chat-day"
                  role="separator"
                  aria-label={`Mensajes de ${item.label.toLowerCase()}`}
                >
                  {item.label}
                </div>
              </li>
            ) : (
              <Line
                key={item.key}
                line={item.entry.line}
                speakers={speakers}
                now={now}
                face={faceOf(item.entry.line)}
              />
            ),
          )}
        </ol>
      </div>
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
        {rollMode || !choice || style === 'ooc' ? null : (
          <label class="chat-speaker">
            Habla:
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
