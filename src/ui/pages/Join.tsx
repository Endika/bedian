import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { inviteTokenFromHash } from '../../application/campaign/invite';
import { MISSING_INVITE_MESSAGE, seatErrorMessage } from '../../application/campaign/seatMessages';
import { withBase } from '../../application/navigation/paths';
import { useSessionState } from '../auth/SessionProvider';
import { pendingInvite } from '../campaign/pendingInvite';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import '../auth/forms.css';

const TITLE = 'Te han invitado a una mesa';

/**
 * The invitation arrives as `#token`, which no server ever sees. It is kept for the tab, in case the
 * person has to sign in first, and taken off the address bar so it is not left in the history.
 */
function takeToken(): string | null {
  const { hash, pathname, search } = window.location;
  const token = inviteTokenFromHash(hash);
  if (hash !== '') window.history.replaceState(window.history.state, '', `${pathname}${search}`);
  if (token === null) return pendingInvite.load();
  pendingInvite.save(token);
  return token;
}

export function Join() {
  const { features, seats } = useServices();
  const { session, ready } = useSessionState();
  const { route } = useLocation();
  const [token] = useState(takeToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error !== null) alert.current?.focus();
  }, [error]);

  // Signed in, the token only has to last as long as this page. Left in the tab, it would pull the
  // person back here from the home page.
  useEffect(() => {
    if (session) pendingInvite.clear();
  }, [session]);

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }
  if (!ready) return <PageHeader title={TITLE} />;
  if (token === null) {
    return (
      <div class="page-narrow">
        <PageHeader title={TITLE} />
        <div class="panel" role="alert">
          <p>{MISSING_INVITE_MESSAGE}</p>
          <p>
            <a href={withBase('/')}>Ir al inicio</a>
          </p>
        </div>
      </div>
    );
  }
  if (!session) {
    return (
      <div class="page-narrow">
        <PageHeader title={TITLE} />
        <div class="panel">
          <p>
            Para sentarte necesitas una cuenta. Entra o crea una: cuando vuelvas, esta invitación te
            estará esperando.
          </p>
          <p>
            <a class="cta" href={withBase('/entrar')}>
              Entrar o crear cuenta
            </a>
          </p>
        </div>
      </div>
    );
  }

  const join = async () => {
    setBusy(true);
    setError(null);
    const result = await seats.acceptInvite(token);
    if (result.ok) {
      route(withBase(`/campanas/${result.value}`));
      return;
    }
    setRefused(result.error === 'invalid_invitation' || result.error === 'own_campaign');
    setBusy(false);
    setError(seatErrorMessage(result.error));
  };

  return (
    <div class="page-narrow">
      {refused ? (
        <PageHeader title={TITLE} />
      ) : (
        <PageHeader
          title={TITLE}
          lead="Hay una plaza esperándote. Pulsa para sentarte a la mesa."
        />
      )}
      <div class="panel">
        <div role="alert">
          {error === null ? null : (
            <p class="form-error" tabIndex={-1} ref={alert}>
              {error}
            </p>
          )}
        </div>
        {refused ? (
          <p>
            <a href={withBase('/campanas')}>Ir a tus campañas</a>
          </p>
        ) : (
          <button type="button" class="button" disabled={busy} onClick={join}>
            Unirme
          </button>
        )}
      </div>
    </div>
  );
}
