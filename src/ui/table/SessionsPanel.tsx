import { useEffect, useRef } from 'preact/hooks';
import { sessionLabel } from '../../application/gamelog/days';
import type { ListedSession, Recap } from '../../application/table/sessionRecap';

export const SESSIONS_PANEL_ID = 'sessions-panel';

type Props = {
  /** The session to recall, on opening the table; none when the person asked for the list. */
  recap: Recap | null;
  /** The closed sessions, the newest first. */
  sessions: readonly ListedSession[];
  onSeeAll(): void;
  onClose(): void;
};

const NO_SUMMARY = 'Sin resumen.';

const titleOf = ({ number, startedAt }: ListedSession): string =>
  sessionLabel({ step: 'start', number, createdAt: startedAt }, new Date());

/**
 * What happened in the sessions before, over the table and out of the way: a sheet that takes the focus when it opens and
 * gives it back with Escape or its button. It opens by itself once with the recap of the last session, and afterwards
 * only when the person asks for the list. It says nothing of why a session has no summary.
 */
export function SessionsPanel({ recap, sessions, onSeeAll, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const recalling = recap !== null;
  // The focus goes to the heading each time the panel changes what it shows.
  useEffect(() => {
    heading.current?.focus();
  }, [recalling]);
  return (
    <section
      id={SESSIONS_PANEL_ID}
      class="sessions-panel"
      role="dialog"
      aria-labelledby={`${SESSIONS_PANEL_ID}-title`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={`${SESSIONS_PANEL_ID}-title`} tabIndex={-1} ref={heading}>
        {recalling ? 'En la última sesión…' : 'Sesiones anteriores'}
      </h2>
      {recalling ? (
        <div class="sessions-panel-body">
          <p class="sessions-panel-when">{titleOf(recap)}</p>
          <p class="sessions-panel-text">{recap.summary}</p>
        </div>
      ) : (
        <ul class="sessions-panel-body sessions-panel-list">
          {sessions.map((session) => (
            <li key={session.number}>
              <h3>{titleOf(session)}</h3>
              <p class="sessions-panel-text">{session.summary ?? NO_SUMMARY}</p>
            </li>
          ))}
        </ul>
      )}
      <div class="sessions-panel-actions">
        {recalling ? (
          <>
            <button type="button" class="button button-quiet" onClick={onSeeAll}>
              Ver todas las sesiones
            </button>
            <button type="button" class="button" onClick={onClose}>
              Entendido
            </button>
          </>
        ) : (
          <button type="button" class="button button-quiet" onClick={onClose}>
            Cerrar
          </button>
        )}
      </div>
    </section>
  );
}
