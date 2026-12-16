import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import {
  readAutoCompanions,
  rememberAutoCompanions,
} from '../../application/campaign/companionTable/autoCompanions';
import { EMPTY_CHRONICLE } from '../../application/campaign/companionTable/chronicle';
import { tableCompanions } from '../../application/campaign/companionTable/companionRound';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { opensWide } from './opensWide';
import { useCompanionTurns } from './useCompanionTurns';
import { useSeats } from './useSeats';

const REFRESH_MS = 5000;

type Props = {
  campaignId: string;
  /** The board the group plays on; none while the game master has not taken the group to one. */
  boardId: string | null;
  /** Whether this table has companions at all: when it has not, the panel is not given and nothing runs. */
  enabled: boolean;
  /** Goes up by one each time a person finishes a turn. */
  turn: number;
  /** The board, given the panel to float over it: this stays mounted when another board is shown. */
  children(panel: ComponentChildren): ComponentChildren;
};

type PanelProps = {
  campaignId: string;
  hasBoard: boolean;
  companions: ReturnType<typeof tableCompanions>;
  auto: boolean;
  onAuto(on: boolean): void;
  turns: ReturnType<typeof useCompanionTurns>;
  open: boolean;
  unread: number;
  onToggle(): void;
};

function Roster({ campaignId, hasBoard, companions, auto, onAuto, turns }: PanelProps) {
  const { log, thinking, play, stop } = turns;
  const busy = thinking !== null;
  if (!hasBoard) {
    return (
      <p class="form-note">
        Los compañeros juegan en el tablero del grupo: lleva primero al grupo a un tablero.
      </p>
    );
  }
  if (companions.length === 0) {
    return (
      <p class="form-note">
        Esta mesa aún no tiene compañeros de la IA.{' '}
        <a href={withBase(`/campanas/${campaignId}`)}>Pídelos desde la campaña</a>.
      </p>
    );
  }
  return (
    <>
      <label class="companions-auto">
        <input
          type="checkbox"
          checked={auto}
          onChange={(event) => onAuto(event.currentTarget.checked)}
        />{' '}
        Los compañeros actúan solos
      </label>
      <p class="form-note">
        {auto
          ? 'Cuando una persona termina su turno, cada compañero juega el suyo, una vez y por orden.'
          : 'Los compañeros esperan: dales la palabra tú con su botón.'}
      </p>
      <ul class="companions-list">
        {companions.map((companion) => (
          <li key={companion.id}>
            <span>{companion.name}</span>
            <button
              type="button"
              class="button button-quiet"
              aria-label={`Que actúe ${companion.name}`}
              aria-disabled={busy ? 'true' : undefined}
              onClick={() => (busy ? undefined : play([companion]))}
            >
              Que actúe
            </button>
          </li>
        ))}
      </ul>
      {busy ? (
        <button type="button" class="button button-quiet" onClick={stop}>
          Parar los turnos que faltan
        </button>
      ) : null}
      <h3 id="companions-log-title">Crónica de los compañeros</h3>
      <div class="companions-log" role="log" aria-labelledby="companions-log-title">
        {log.length === 0 ? (
          <p class="form-note">{EMPTY_CHRONICLE}</p>
        ) : (
          <ol>
            {log.map((entry, index) => (
              <li key={index} data-kind={entry.kind}>
                {entry.kind === 'speech' ? (
                  <p>
                    <strong>{entry.author}:</strong> «{entry.text}»
                  </p>
                ) : (
                  <p>{entry.text}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}

/**
 * The companions of the table, floating over the board in its bar: a button that opens the panel,
 * and under it what the companions did last, which is on screen even with the panel folded.
 */
function Panel(props: PanelProps) {
  const { open, unread, onToggle, turns } = props;
  const toggleButton = useRef<HTMLButtonElement>(null);
  const { error, note, notices } = turns;
  const quiet = !open && note === '' && notices.length === 0 && error === null;
  return (
    <section class="table-companions" aria-label="Compañeros IA" onContextMenu={stopEvent}>
      <button
        type="button"
        class="button button-quiet table-companions-toggle"
        aria-expanded={open}
        aria-controls={open ? 'companions-body' : undefined}
        onClick={onToggle}
        ref={toggleButton}
      >
        Compañeros IA
        {unread > 0 ? (
          <span class="table-companions-badge">
            <span aria-hidden="true">{unread}</span>
            <span class="visually-hidden">{`, ${unread} sin leer`}</span>
          </span>
        ) : null}
      </button>
      <div class="table-companions-pop" data-quiet={quiet}>
        <div class="table-companions-status" role="status">
          {note === '' ? null : <p>{note}</p>}
          {notices.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
        {error === null ? null : (
          <div class="table-companions-error">
            <p class="form-error" role="alert">
              {error}
            </p>
            <button
              type="button"
              class="button button-quiet"
              onClick={() => {
                turns.dismissError();
                toggleButton.current?.focus();
              }}
            >
              Cerrar el aviso
            </button>
          </div>
        )}
        {open ? (
          <div class="table-companions-body" id="companions-body">
            <Roster {...props} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

const stopEvent = (event: Event) => event.stopPropagation();

/**
 * What the game master of a table played by the AI has for its companions: who they are, when they
 * play, and what they told. The turns are one per table, whichever board the game master looks at.
 */
export function CompanionsAtTable({ campaignId, boardId, enabled, turn, children }: Props) {
  const seats = useSeats(campaignId, enabled, REFRESH_MS);
  const companions = tableCompanions(seats);
  const [auto, setAuto] = useState(() => readAutoCompanions(browserStorage(), campaignId));
  const turns = useCompanionTurns({
    campaignId,
    boardId: enabled ? boardId : null,
    companions,
    auto,
    turn,
  });
  const [open, setOpen] = useState(opensWide);
  const [read, setRead] = useState(0);

  const toggle = () => {
    if (open) setRead(turns.finished);
    setOpen(!open);
  };
  const choose = (on: boolean) => {
    setAuto(on);
    rememberAutoCompanions(browserStorage(), campaignId, on);
  };
  return children(
    !enabled ? null : (
      <Panel
        campaignId={campaignId}
        hasBoard={boardId !== null}
        companions={companions}
        auto={auto}
        onAuto={choose}
        turns={turns}
        open={open}
        unread={open ? 0 : turns.finished - read}
        onToggle={toggle}
      />
    ),
  );
}
