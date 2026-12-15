import { useState } from 'preact/hooks';
import {
  readAutoCompanions,
  rememberAutoCompanions,
} from '../../application/campaign/companionTable/autoCompanions';
import { EMPTY_CHRONICLE } from '../../application/campaign/companionTable/chronicle';
import { tableCompanions } from '../../application/campaign/companionTable/companionRound';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { useCompanionTurns } from './useCompanionTurns';
import { useSeats } from './useSeats';

const REFRESH_MS = 5000;

type Props = {
  campaignId: string;
  /** The board the group plays on; none while the game master has not taken the group to one. */
  boardId: string | null;
  /** Goes up by one each time a person finishes a turn. */
  turn: number;
};

type PlayProps = Props & { boardId: string };

function Companions({ campaignId, boardId, turn }: PlayProps) {
  const seats = useSeats(campaignId, true, REFRESH_MS);
  const companions = tableCompanions(seats);
  const [auto, setAuto] = useState(() => readAutoCompanions(browserStorage(), campaignId));
  const { log, error, note, thinking, play, stop } = useCompanionTurns({
    campaignId,
    boardId,
    companions,
    auto,
    turn,
  });
  const busy = thinking !== null;

  const toggle = (on: boolean) => {
    setAuto(on);
    rememberAutoCompanions(browserStorage(), campaignId, on);
  };

  if (companions.length === 0) {
    return (
      <section class="companions-table" aria-labelledby="companions-title">
        <h3 id="companions-title">Compañeros IA</h3>
        <p class="form-note">
          Esta mesa aún no tiene compañeros de la IA.{' '}
          <a href={withBase(`/campanas/${campaignId}`)}>Pídelos desde la campaña</a>.
        </p>
      </section>
    );
  }

  return (
    <section class="companions-table" aria-labelledby="companions-title">
      <h3 id="companions-title">Compañeros IA</h3>
      <label class="companions-auto">
        <input
          type="checkbox"
          checked={auto}
          onChange={(event) => toggle(event.currentTarget.checked)}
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
      <p class="form-status" role="status">
        {note}
      </p>
      {busy ? (
        <button type="button" class="button button-quiet" onClick={stop}>
          Parar los turnos que faltan
        </button>
      ) : null}
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <h4 id="companions-log-title">Crónica de los compañeros</h4>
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
    </section>
  );
}

/** What the game master of a table played by the AI has for its companions: who they are, when they play, and what they told. */
export function CompanionsAtTable(props: Props) {
  if (props.boardId === null) {
    return (
      <section class="companions-table" aria-labelledby="companions-title">
        <h3 id="companions-title">Compañeros IA</h3>
        <p class="form-note">
          Los compañeros juegan en el tablero del grupo: lleva primero al grupo a un tablero.
        </p>
      </section>
    );
  }
  return <Companions {...props} boardId={props.boardId} />;
}
