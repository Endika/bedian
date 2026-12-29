import { type ComponentChildren, Fragment } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, type PortraitFace } from '../../application/assets/portraitFace';
import type { ChatLine } from '../../application/gamelog/chatLines';
import { withDays } from '../../application/gamelog/days';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { foldRuns, holds } from '../../application/gamelog/runs';
import { type TimelineEntry, toTimeline } from '../../application/gamelog/timeline';
import type { Speakers } from '../../application/table/speakers';
import type { Waiting } from '../../application/table/turnBanner';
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
  log: GameLogView;
  userId: string;
  whoOf: (actor: GameActor) => string;
  /** The round is past the players: what is said now waits for the game master's next answer. */
  queued?: boolean;
  /** While the AI answers nobody may write; null when nothing is awaited. */
  thinking?: Waiting | null;
  turnNote?: string | null;
  onReading?(): void;
  /** A hidden chat goes back to the newest line when it shows. */
  active?: boolean;
  rolling?: ComponentChildren;
  /** Who the viewer may speak as, and what such a line is called. */
  tokens?: readonly (Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'characterId' | 'label'> &
    PortraitFace)[];
  /** A game master may speak through any party token. */
  isGm?: boolean;
  aiRuns?: boolean;
  /** Speaks unless another token is picked. */
  selectedId?: string | null;
  /** Empty out of a combat. */
  turnOf?: readonly string[];
  companions?: readonly string[];
  speakers: Speakers;
  asGm?: boolean;
  /** Replaced in tests. */
  now?: () => Date;
  /** Replaced in tests. */
  newKey?: () => string;
};

const currentTime = () => new Date();

export function ChatPanel({
  campaignId,
  log,
  userId,
  whoOf,
  queued = false,
  thinking = null,
  turnNote = null,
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
        turnNote={turnNote}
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
