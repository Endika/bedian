import { useState } from 'preact/hooks';
import { accountErrorMessage } from '../../../application/account/messages';
import { DELETE_CONFIRMATION, isDeleteConfirmed } from '../../../application/account/rules';
import { Field } from '../../auth/Field';
import { useServices } from '../../services/ServicesProvider';

export function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { account } = useServices();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async (event: Event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const result = await account.deleteOwnAccount();
    setBusy(false);
    if (result.ok) onDeleted();
    else setError(accountErrorMessage(result.error));
  };

  return (
    <section class="section section-danger" aria-labelledby="delete-heading">
      <h2 id="delete-heading">Borrar mi cuenta</h2>
      <p>Se borran tu cuenta y tu perfil al instante. No se puede deshacer.</p>
      <form class="form" onSubmit={remove}>
        <Field
          id="delete-confirmation"
          label={`Escribe ${DELETE_CONFIRMATION} para confirmar`}
          type="text"
          value={typed}
          autocomplete="off"
          error={undefined}
          onInput={setTyped}
        />
        <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
        <button class="button" type="submit" disabled={busy || !isDeleteConfirmed(typed)}>
          Borrar mi cuenta
        </button>
      </form>
    </section>
  );
}
