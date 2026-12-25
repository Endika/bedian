import { type ComponentChildren, Fragment } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, type PortraitFace } from '../../application/assets/portraitFace';
import type { ChatLine } from '../../application/gamelog/chatLines';
import { withDays } from '../../application/gamelog/days';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { foldRuns, holds } from '../../application/gamelog/runs';
import { type TimelineEntry, toTimeline } from '../../application/gamelog/timeline';
import type { Speakers } from '../../application/table/speakers';
import type { BoardToken } from '../../domain/board/BoardToken';
import { usePortraits } from '../board/usePortraits';
import { Composer } from './Composer';
import { Line } from './Line';
import { Run } from './Run';
import { useChatLines } from './useChatLines';
import type { GameLogView } from './useGameLog';
import { useReadingPlace } from './useReadingPlace';
import './chat.css';

const FRESH_LABEL = 'Nuevo';

type Props = {
  campaignId: string;
  /** The record the chat shows and writes to, held by the table. */
  log: GameLogView;
  userId: string;
  /** The name to show for whoever wrote or did something. */
  whoOf: (actor: GameActor) => string;
  /** Whether the round is past the players: what is said now waits for the game master's next answer. */
  queued?: boolean;
  /** What the table waits for while the AI answers, when nobody may write, or null. */
  thinking?: string | null;
  /** The person has turned to the chat, to read it or to write. */
  onReading?(): void;
  /** Whether the chat is on screen: a chat that was hidden goes back to the newest line when it shows. */
  active?: boolean;
  /** What the «Tirada» mode shows in place of the box: the dice and their options. */
  rolling?: ComponentChildren;
  /** The tokens of the board on screen: who the viewer may speak as, and what a line said through one is called. */
  tokens?: readonly (Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'characterId' | 'label'> &
    PortraitFace)[];
  /** Whether the viewer is the game master, who may speak through any party token. */
  isGm?: boolean;
  /** The AI is the game master of the table. */
  aiRuns?: boolean;
  /** The token the viewer has selected on the board, which speaks unless another is picked. */
  selectedId?: string | null;
  /** The tokens of the turn of a combat, or none out of one. */
  turnOf?: readonly string[];
  /** The characters the AI plays. */
  companions?: readonly string[];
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

/** The chat of the table: what each person does, says or comments, and the rolls, in order. */
export function ChatPanel({
  campaignId,
  log,
  userId,
  whoOf,
  queued = false,
  thinking = null,
  onReading,
  active = true,
  rolling,
  tokens = [],
  isGm = false,
  aiRuns = false,
  selectedId = null,
  turnOf = [],
  companions = [],
  speakers,
  asGm = false,
  now = currentTime,
  newKey = () => crypto.randomUUID(),
}: Props) {
  const logBox = useRef<HTMLDivElement>(null);
  const [rollMode, setRollMode] = useState(false);
  const lines = useChatLines(log.events, whoOf, tokens, asGm);
  const timeline = useMemo(() => toTimeline(lines), [lines]);
  const items = useMemo(() => foldRuns(withDays(timeline, now())), [timeline, now]);
  const portraits = usePortraits(tokens.map(faceKey));
  const faceOf = ({ by }: ChatLine): HTMLImageElement | undefined => {
    const token = tokens.find(({ id }) => id === by.tokenId);
    const key = token && faceKey(token);
    return key ? portraits.get(key) : undefined;
  };

  const { fresh, behind, onScroll, toEnd } = useReadingPlace(logBox, {
    timeline,
    loaded: log.loaded,
    active,
    pictures: portraits,
    own: ({ line: { by } }) => by.actor.kind === 'person' && by.actor.userId === userId,
  });
  const line = ({ key, line }: TimelineEntry) => (
    <Line key={key} line={line} speakers={speakers} now={now} face={faceOf(line)} />
  );

  return (
    <section
      class="section chat-panel"
      aria-labelledby="chat-title"
      onFocusIn={(event) => {
        if (event.target instanceof HTMLTextAreaElement) onReading?.();
      }}
    >
      <h2 id="chat-title" class="visually-hidden">
        Conversación de la mesa
      </h2>
      {log.error ? (
        <p class="form-error" role="alert">
          {log.error}
        </p>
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
        onScroll={onScroll}
        onTouchEnd={onReading}
      >
        {log.loadOlder ? (
          <button class="button button-quiet chat-older" type="button" onClick={log.loadOlder}>
            Ver mensajes anteriores
          </button>
        ) : null}
        {log.loaded && timeline.length === 0 ? (
          <p class="form-note">Aún no se ha dicho nada en esta mesa.</p>
        ) : null}
        <ol class="chat-list">
          {items.map((item) => (
            <Fragment key={item.key}>
              {item.kind !== 'day' && fresh !== null && holds(item, fresh) ? (
                <li role="none" class="chat-day-item">
                  {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold what it says */}
                  <div class="chat-day chat-fresh" role="separator" aria-label={FRESH_LABEL}>
                    {FRESH_LABEL}
                  </div>
                </li>
              ) : null}
              {item.kind === 'day' ? (
                <li role="none" class="chat-day-item">
                  {/* biome-ignore lint/a11y/useSemanticElements: an hr cannot hold the visible name of the day */}
                  <div
                    class="chat-day"
                    role="separator"
                    aria-label={`Mensajes de ${item.label.toLowerCase()}`}
                  >
                    {item.label}
                  </div>
                </li>
              ) : item.kind === 'run' ? (
                <Run entries={item.entries} speakers={speakers} line={line} />
              ) : (
                line(item.entry)
              )}
            </Fragment>
          ))}
        </ol>
      </div>
      {behind ? (
        <div class="chat-latest">
          <button
            class="button button-quiet"
            type="button"
            onClick={() => {
              toEnd();
              logBox.current?.focus();
            }}
          >
            Ir a lo último
          </button>
        </div>
      ) : null}
      <Composer
        campaignId={campaignId}
        log={log}
        userId={userId}
        isGm={isGm}
        aiRuns={aiRuns}
        queued={queued}
        thinking={thinking}
        tokens={tokens}
        selectedId={selectedId}
        turnOf={turnOf}
        companions={companions}
        rolling={rollMode}
        onRolling={setRollMode}
        newKey={newKey}
      />
      <div class="chat-rolling" data-shown={rollMode}>
        {rolling}
      </div>
    </section>
  );
}
