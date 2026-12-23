import { useRoute } from 'preact-iso';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { withBase } from '../../application/navigation/paths';
import { useSessionState } from '../auth/SessionProvider';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SandboxSeat } from '../table/seat/SandboxSeat';
import { Seat } from '../table/seat/Seat';

const TITLE = 'Mesa';

export function Table() {
  const { features } = useServices();
  const { id } = useRoute().params as { id?: string };
  const { session, ready } = useSessionState();

  if (!features.accounts) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </>
    );
  }

  if (!ready) return <PageHeader title={TITLE} />;

  if (!session) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para sentarte a la
          mesa.
        </p>
      </>
    );
  }

  return id ? (
    <Seat
      key={id}
      campaignId={id}
      settingsPath={`/campanas/${id}/ajustes`}
      userId={session.userId}
    />
  ) : (
    <SandboxSeat userId={session.userId} />
  );
}
