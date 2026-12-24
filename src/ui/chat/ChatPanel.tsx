import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, type PortraitFace } from '../../application/assets/portraitFace';
import type { ChatLine } from '../../application/gamelog/chatLines';
import { withDays } from '../../application/gamelog/days';
import type { GameActor } from '../../application/gamelog/GameEvent';
import { toTimeline } from '../../application/gamelog/timeline';
import type { Speakers } from '../../application/table/speakers';
import type { BoardToken } from '../../domain/board/BoardToken';
import { usePortraits } from '../board/usePortraits';
import { Composer } from './Composer';
import { Line } from './Line';
import { useChatLines } from './useChatLines';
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
  /** The AI is the game master of the table. */
  aiRuns?: boolean;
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
  aiRuns = false,
  selectedId = null,
  speakers,
  asGm = false,
  now = currentTime,
  newKey = () => crypto.randomUUID(),
}: Props) {
  const logBox = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const lastTop = useRef(0);
  const tall = useRef(0);
  const [rollMode, setRollMode] = useState(false);
  const lines = useChatLines(log.events, whoOf, tokens, asGm);
  const timeline = useMemo(() => toTimeline(lines), [lines]);
  const items = useMemo(() => withDays(timeline, now()), [timeline, now]);
  const portraits = usePortraits(tokens.map(faceKey));
  const faceOf = ({ by }: ChatLine): HTMLImageElement | undefined => {
    const token = tokens.find(({ id }) => id === by.tokenId);
    const key = token && faceKey(token);
    return key ? portraits.get(key) : undefined;
  };

  useEffect(() => {
    const box = logBox.current;
    if (box && atBottom.current) box.scrollTop = box.scrollHeight;
  }, [timeline, active, portraits]);

  // Older lines come in over the ones being read, which stay where they were.
  const first = timeline[0]?.key;
  useLayoutEffect(() => {
    const box = logBox.current as HTMLDivElement;
    if (!atBottom.current) box.scrollTop += box.scrollHeight - tall.current;
  }, [first]);
  useLayoutEffect(() => {
    tall.current = (logBox.current as HTMLDivElement).scrollHeight;
  });

  // What stands over the chat in a combat takes room from it, and a log that shrinks no longer shows its end.
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const box = logBox.current as HTMLDivElement;
    const sizes = new ResizeObserver(() => {
      if (atBottom.current) box.scrollTop = box.scrollHeight;
    });
    sizes.observe(box);
    return () => sizes.disconnect();
  }, []);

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
          const near = box.scrollHeight - box.scrollTop - box.clientHeight < 24;
          // Lines that come in while the log is still going down leave it far from the end: only going up is the reader's doing.
          if (near || box.scrollTop < lastTop.current) atBottom.current = near;
          lastTop.current = box.scrollTop;
        }}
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
      <Composer
        campaignId={campaignId}
        log={log}
        userId={userId}
        isGm={isGm}
        aiRuns={aiRuns}
        queued={queued}
        tokens={tokens}
        selectedId={selectedId}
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
