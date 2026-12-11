import type { ComponentChildren } from 'preact';
import type { Session } from '../../../application/auth/AuthGateway';
import { UNCONFIGURED_MESSAGE } from '../../../application/auth/messages';
import { withBase } from '../../../application/navigation/paths';
import { useSessionState } from '../../auth/SessionProvider';
import { PageHeader } from '../../layout/PageHeader';
import { useServices } from '../../services/ServicesProvider';

/** What a page that needs an account shows until there is one; once there is, `children` gets the session. */
export function SignedIn({
  title,
  purpose,
  children,
}: {
  readonly title: string;
  /** What the person came to do, to finish "entra primero para …". */
  readonly purpose: string;
  readonly children: (session: Session) => ComponentChildren;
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
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para {purpose}.
        </p>
      </div>
    );
  }
  return <>{children(session)}</>;
}
