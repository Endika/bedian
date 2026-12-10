import { useState } from 'preact/hooks';
import type { ActionResult } from '../../application/auth/AuthGateway';
import { authErrorMessage } from '../../application/auth/messages';
import {
  hasErrors,
  type NewPasswordErrors,
  validateNewPassword,
} from '../../application/auth/validation';
import { Field } from './Field';
import { focusField } from './focusField';

type NewPasswordFormProps = {
  save(password: string): Promise<ActionResult>;
  savedMessage: string;
};

export function NewPasswordForm({ save, savedMessage }: NewPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const submit = async (event: Event) => {
    event.preventDefault();
    setSaved(false);
    setFormError(null);
    const found = validateNewPassword(password, confirmation);
    setErrors(found);
    if (hasErrors(found)) {
      focusField(found.password ? 'new-password' : 'confirm-password');
      return;
    }
    setPending(true);
    const result = await save(password);
    setPending(false);
    if (result.ok) {
      setPassword('');
      setConfirmation('');
      setSaved(true);
    } else {
      setFormError(authErrorMessage(result.error));
    }
  };

  return (
    <form class="form" noValidate onSubmit={submit}>
      <Field
        id="new-password"
        label="Nueva contraseña"
        type="password"
        value={password}
        autocomplete="new-password"
        error={errors.password}
        onInput={setPassword}
      />
      <Field
        id="confirm-password"
        label="Repite la contraseña"
        type="password"
        value={confirmation}
        autocomplete="new-password"
        error={errors.confirmation}
        onInput={setConfirmation}
      />
      <div role="alert">{formError ? <p class="form-error">{formError}</p> : null}</div>
      <div role="status">{saved ? <p class="form-status">{savedMessage}</p> : null}</div>
      <button class="button" type="submit" disabled={pending}>
        Cambiar contraseña
      </button>
    </form>
  );
}
