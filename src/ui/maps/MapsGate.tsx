import type { ComponentChildren } from 'preact';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { withBase } from '../../application/navigation/paths';
import { useSessionState } from '../auth/SessionProvider';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

/** The maps belong to a signed in person: without accounts or a session there is only a way in. */
export function MapsGate({
  title,
  children,
}: {
  title: string;
  children(userId: string): ComponentChildren;
}) {
  const { features } = useServices();
  const { session, ready } = useSessionState();

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title={title} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }
  if (!ready) return <PageHeader title={title} />;
  if (!session) {
    return (
      <div class="page-narrow">
        <PageHeader title={title} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para ver tus
          mapas.
        </p>
      </div>
    );
  }
  return <>{children(session.userId)}</>;
}
