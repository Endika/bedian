import { useState } from 'preact/hooks';
import {
  PASSWORD_CHANGED_MESSAGE,
  RESET_EXPIRED_MESSAGE,
  UNCONFIGURED_MESSAGE,
} from '../../application/auth/messages';
import { withBase } from '../../application/navigation/paths';
import { NewPasswordForm } from '../auth/NewPasswordForm';
import { useSessionState } from '../auth/SessionProvider';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

type Stage = 'form' | 'expired' | 'done';

export function ResetPassword() {
  const { auth, features } = useServices();
  const { session, ready } = useSessionState();
  const [stage, setStage] = useState<Stage>('form');

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title="Elegir contraseña" />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div class="page-narrow">
        <PageHeader title="Elegir contraseña" />
        <p class="panel" role="status">
          {PASSWORD_CHANGED_MESSAGE} <a href={withBase('/cuenta')}>Ir a tu cuenta</a>
        </p>
      </div>
    );
  }

  if (!ready) return <PageHeader title="Elegir contraseña" />;

  if (stage === 'expired' || !session) {
    return (
      <div class="page-narrow">
        <PageHeader title="Elegir contraseña" />
        <p class="panel" role="status">
          {RESET_EXPIRED_MESSAGE} <a href={withBase('/recuperar')}>Pedir otro enlace</a>
        </p>
      </div>
    );
  }

  const save = async (password: string) => {
    const result = await auth.updatePassword(password);
    if (result.ok) setStage('done');
    else if (result.error === 'session_expired') setStage('expired');
    return result;
  };

  return (
    <div class="page-narrow">
      <PageHeader title="Elegir contraseña" lead="Elige la contraseña con la que vas a entrar." />
      <div class="panel">
        <NewPasswordForm save={save} savedMessage={PASSWORD_CHANGED_MESSAGE} />
      </div>
    </div>
  );
}
