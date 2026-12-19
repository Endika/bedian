import { useState } from 'preact/hooks';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { SessionSummary } from './SessionSummary';
import { useSessions } from './useSessions';
import './sessions.css';

const CLOSE_BODY =
  'Se anotará en el chat para toda la mesa. Si hay un combate en marcha, se queda como está y sigue en la próxima sesión.';

/**
 * Whether a session is going on at the table, for everyone; and for the game master the way to
 * start one and to close it. It says nothing until the sessions are read, so a server that does not
 * have them shows no control that cannot work.
 */
export function SessionControl({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const view = useSessions(campaignId);
  const { loaded, open, closed, busy, start, end } = view;
  // The number of the session the question is about: if it closes meanwhile, the question goes with it.
  const [asking, setAsking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return null;

  const ask = (number: number) => {
    setError(null);
    setAsking(number);
  };

  const begin = async () => {
    setError(null);
    setError(await start());
  };

  const close = async () => {
    setError(null);
    const message = await end();
    setError(message);
    if (message === null) setAsking(null);
  };

  const dialog = open !== null && asking === open.number;

  return (
    <div class="session-control">
      <p class="session-status" role="status">
        {open ? `Sesión ${open.number} en curso` : ''}
      </p>
      {isGm ? (
        <button
          type="button"
          class="button button-quiet"
          aria-disabled={busy}
          onClick={open ? () => ask(open.number) : begin}
        >
          {busy && !open ? 'Empezando…' : open ? 'Cerrar la sesión' : 'Empezar una sesión'}
        </button>
      ) : null}
      {error !== null && !dialog ? (
        <p class="form-error session-error" role="alert">
          {error}
        </p>
      ) : null}
      {isGm && closed !== null ? (
        <SessionSummary key={closed.number} session={closed} view={view} />
      ) : null}
      {dialog ? (
        <ConfirmDialog
          id="close-session"
          title={`¿Cerrar la sesión ${open.number}?`}
          body={CLOSE_BODY}
          confirmLabel="Cerrar la sesión"
          cancelLabel="Seguir jugando"
          busy={busy}
          error={error}
          onConfirm={close}
          onCancel={() => {
            setError(null);
            setAsking(null);
          }}
        />
      ) : null}
    </div>
  );
}
