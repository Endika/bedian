import { useState } from 'preact/hooks';
import {
  authErrorMessage,
  RESET_REQUESTED_MESSAGE,
  UNCONFIGURED_MESSAGE,
} from '../../application/auth/messages';
import { validateEmail } from '../../application/auth/validation';
import { withBase } from '../../application/navigation/paths';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { useHumanCheck } from '../auth/HumanCheck';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

export function ForgotPassword() {
  const { auth, features } = useServices();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const humanCheck = useHumanCheck();

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title="Recuperar contraseña" />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }

  const submit = async (event: Event) => {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    const found = validateEmail(email);
    setEmailError(found);
    if (found) {
      focusField('email');
      return;
    }
    setPending(true);
    const result = await auth.requestPasswordReset(email.trim(), humanCheck.token);
    setPending(false);
    humanCheck.reset();
    if (result.ok) setNotice(RESET_REQUESTED_MESSAGE);
    else setFormError(authErrorMessage(result.error));
  };

  return (
    <div class="page-narrow">
      <PageHeader
        title="Recuperar contraseña"
        lead="Escribe tu email y te enviamos un enlace para elegir otra."
      />
      <div class="panel">
        <form class="form" noValidate onSubmit={submit}>
          <Field
            id="email"
            label="Email"
            type="email"
            value={email}
            autocomplete="email"
            error={emailError}
            onInput={setEmail}
          />
          {humanCheck.widget}
          <div role="alert">{formError ? <p class="form-error">{formError}</p> : null}</div>
          <div role="status">{notice ? <p class="form-status">{notice}</p> : null}</div>
          <button
            class="button"
            type="submit"
            disabled={pending || (humanCheck.enabled && !humanCheck.token)}
          >
            Enviar enlace
          </button>
        </form>
        <p>
          <a href={withBase('/entrar')}>Volver a entrar</a>
        </p>
      </div>
    </div>
  );
}
