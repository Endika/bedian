import { useState } from 'preact/hooks';
import {
  authErrorMessage,
  CONFIRMATION_SENT_MESSAGE,
  GOOGLE_FAILED_MESSAGE,
  UNCONFIGURED_MESSAGE,
} from '../../application/auth/messages';
import {
  type CredentialErrors,
  hasErrors,
  validateCredentials,
} from '../../application/auth/validation';
import { withBase } from '../../application/navigation/paths';
import { Field } from '../auth/Field';
import { focusField } from '../auth/focusField';
import { useHumanCheck } from '../auth/HumanCheck';
import { useSession } from '../auth/SessionProvider';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';

type Mode = 'signin' | 'signup';

export function SignIn() {
  const { auth, features } = useServices();
  const session = useSession();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<CredentialErrors>({});
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const humanCheck = useHumanCheck();
  const signingUp = mode === 'signup';

  if (session) {
    return (
      <div class="page-narrow">
        <PageHeader title="Entrar" />
        <p class="panel">
          Ya has entrado como {session.email}. <a href={withBase('/cuenta')}>Ir a tu cuenta</a>
        </p>
      </div>
    );
  }

  if (!features.accounts) {
    return (
      <div class="page-narrow">
        <PageHeader title="Entrar" />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </div>
    );
  }

  const switchMode = () => {
    setMode(signingUp ? 'signin' : 'signup');
    setErrors({});
    setFormError(null);
    setNotice(null);
  };

  const submit = async (event: Event) => {
    event.preventDefault();
    const found = validateCredentials(email, password);
    setErrors(found);
    if (hasErrors(found)) {
      focusField(found.email ? 'email' : 'password');
      return;
    }
    setPending(true);
    setFormError(null);
    setNotice(null);
    try {
      const result = signingUp
        ? await auth.signUp(email.trim(), password, humanCheck.token)
        : await auth.signIn(email.trim(), password, humanCheck.token);
      if (!result.ok) setFormError(authErrorMessage(result.error));
      else if ('needsConfirmation' in result) setNotice(CONFIRMATION_SENT_MESSAGE);
    } finally {
      setPending(false);
      humanCheck.reset();
    }
  };

  const google = async () => {
    setFormError(null);
    try {
      await auth.signInWithGoogle();
    } catch {
      setFormError(GOOGLE_FAILED_MESSAGE);
    }
  };

  return (
    <div class="page-narrow">
      <PageHeader title={signingUp ? 'Crear cuenta' : 'Entrar'} />
      <div class="panel">
        <form class="form" noValidate onSubmit={submit}>
          <Field
            id="email"
            label="Email"
            type="email"
            value={email}
            autocomplete="email"
            error={errors.email}
            onInput={setEmail}
          />
          <Field
            id="password"
            label="Contraseña"
            type="password"
            value={password}
            autocomplete={signingUp ? 'new-password' : 'current-password'}
            error={errors.password}
            onInput={setPassword}
          />
          {signingUp ? (
            <p class="form-note">
              Al crear la cuenta aceptas la{' '}
              <a href={withBase('/privacidad')}>política de privacidad</a>.
            </p>
          ) : null}
          {humanCheck.widget}
          <div role="alert">{formError ? <p class="form-error">{formError}</p> : null}</div>
          <div role="status">{notice ? <p class="form-status">{notice}</p> : null}</div>
          <button
            class="button"
            type="submit"
            disabled={pending || (humanCheck.enabled && !humanCheck.token)}
          >
            {signingUp ? 'Crear cuenta' : 'Entrar'}
          </button>
        </form>
        {features.googleSignIn ? (
          <p>
            <button class="button button-quiet" type="button" onClick={google}>
              Entrar con Google
            </button>
          </p>
        ) : null}
        {signingUp ? null : (
          <p class="form-note">
            <a href={withBase('/recuperar')}>¿Has olvidado la contraseña?</a>
          </p>
        )}
        <p>
          <button class="button button-quiet" type="button" onClick={switchMode}>
            {signingUp ? '¿Ya tienes cuenta? Entra' : '¿Aún no tienes cuenta? Crea una'}
          </button>
        </p>
      </div>
    </div>
  );
}
