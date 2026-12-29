import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { PASSWORD_CHANGED_MESSAGE, UNCONFIGURED_MESSAGE } from '../../../application/auth/messages';
import { clearLocalData } from '../../../application/board/editor/draftStore';
import { withBase } from '../../../application/navigation/paths';
import { NewPasswordForm } from '../../auth/NewPasswordForm';
import { useSessionState } from '../../auth/SessionProvider';
import { PageHeader } from '../../layout/PageHeader';
import { useServices } from '../../services/ServicesProvider';
import { DeleteAccount } from './DeleteAccount';
import { DiceColour } from './DiceColour';
import { DisplayName } from './DisplayName';
import { DownloadData } from './DownloadData';
import { OpinionsLink } from './OpinionsLink';
import { Usage } from './Usage';

const TITLE = 'Tu cuenta';
const DELETED_MESSAGE = 'Tu cuenta y tu perfil se han borrado.';

const Notice = ({ children }: { children: ComponentChildren }) => (
  <div class="page-narrow">
    <PageHeader title={TITLE} />
    {children}
  </div>
);

export function Account() {
  const { auth, features } = useServices();
  const { session, ready } = useSessionState();
  const [deleted, setDeleted] = useState(false);

  if (deleted || !features.accounts) {
    return (
      <Notice>
        <p class="panel" role="status">
          {deleted ? DELETED_MESSAGE : UNCONFIGURED_MESSAGE}
        </p>
      </Notice>
    );
  }
  if (!ready) return <PageHeader title={TITLE} />;
  if (!session) {
    return (
      <Notice>
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para ver tu
          cuenta.
        </p>
      </Notice>
    );
  }

  const { userId, email } = session;
  const signOut = () => {
    clearLocalData(userId);
    return auth.signOut();
  };

  return (
    <div class="page-narrow">
      <PageHeader title={TITLE} lead={`Has entrado como ${email}.`} />
      <DisplayName userId={userId} />
      <DiceColour userId={userId} />
      <Usage />

      <section class="section" aria-labelledby="password-heading">
        <h2 id="password-heading">Cambiar contraseña</h2>
        <NewPasswordForm
          save={(password) => auth.updatePassword(password)}
          savedMessage={PASSWORD_CHANGED_MESSAGE}
        />
      </section>

      <OpinionsLink />
      <DownloadData />

      <section class="section" aria-labelledby="session-heading">
        <h2 id="session-heading">Sesión</h2>
        <button class="button button-quiet" type="button" onClick={signOut}>
          Salir
        </button>
      </section>

      <DeleteAccount
        onDeleted={() => {
          clearLocalData(userId);
          setDeleted(true);
        }}
      />
    </div>
  );
}
