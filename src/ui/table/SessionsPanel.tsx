import { useEffect, useRef } from 'preact/hooks';
import { sessionLabel } from '../../application/gamelog/days';
import type { ListedSession, Recap } from '../../application/table/sessionRecap';

export const SESSIONS_PANEL_ID = 'sessions-panel';

type Props = {
  /** Null when the person asked for the list. */
  recap: Recap | null;
  /** Newest first. */
  sessions: readonly ListedSession[];
  onSeeAll(): void;
  onClose(): void;
};

const NO_SUMMARY = 'Sin resumen.';

const titleOf = ({ number, startedAt }: ListedSession): string =>
  sessionLabel({ step: 'start', number, createdAt: startedAt }, new Date());

/** Takes the focus and gives it back; opens by itself only once, with the last session's recap. It never says why a session has no summary. */
export function SessionsPanel({ recap, sessions, onSeeAll, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const recalling = recap !== null;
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
