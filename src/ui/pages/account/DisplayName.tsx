import { useEffect, useState } from 'preact/hooks';
import { accountErrorMessage } from '../../../application/account/messages';
import { MAX_DISPLAY_NAME_LENGTH, validateDisplayName } from '../../../application/account/rules';
import { Field } from '../../auth/Field';
import { focusField } from '../../auth/focusField';
import { useProfile } from '../../auth/ProfileProvider';
import { useServices } from '../../services/ServicesProvider';

const SAVED_MESSAGE = 'Tu nombre ya está en la crónica.';

export function DisplayName({ userId }: { userId: string }) {
  const { account } = useServices();
  const { displayName, setDisplayName } = useProfile();
  const [name, setName] = useState(displayName ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setName(displayName ?? ''), [displayName]);

  const save = async (event: Event) => {
    event.preventDefault();
    setSaved(false);
    const found = validateDisplayName(name);
    setError(found);
    if (found) {
      focusField('display-name');
      return;
    }
    const trimmed = name.trim();
    setBusy(true);
    const result = await account.updateDisplayName(userId, trimmed);
    setBusy(false);
    if (result.ok) {
      setDisplayName(trimmed);
      setSaved(true);
    } else setError(accountErrorMessage(result.error));
  };

  return (
    <section class="section" aria-labelledby="name-heading">
      <h2 id="name-heading">Tu nombre en la mesa</h2>
      <form class="form" noValidate onSubmit={save}>
        <Field
          id="display-name"
          label="Nombre visible"
          type="text"
          value={name}
          autocomplete="nickname"
          error={error}
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          onInput={setName}
        />
        <div role="status">{saved ? <p class="form-status">{SAVED_MESSAGE}</p> : null}</div>
        <button class="button" type="submit" disabled={busy}>
          Guardar nombre
        </button>
      </form>
    </section>
  );
}
