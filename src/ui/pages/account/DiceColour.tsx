import { useState } from 'preact/hooks';
import { accountErrorMessage } from '../../../application/account/messages';
import { useProfile } from '../../auth/ProfileProvider';
import { DieColorPicker } from '../../dice/DieColorPicker';
import { useServices } from '../../services/ServicesProvider';

export function DiceColour({ userId }: { userId: string }) {
  const { account } = useServices();
  const { dieColor, setDieColor } = useProfile();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (id: string | null) => {
    setError(null);
    setBusy(true);
    const result = await account.updateDieColor(userId, id);
    setBusy(false);
    if (result.ok) setDieColor(id);
    else setError(accountErrorMessage(result.error));
  };

  return (
    <section class="section" aria-labelledby="dice-heading">
      <h2 id="dice-heading">Tus dados</h2>
      <p>Toda la mesa verá tus tiradas con este color.</p>
      <DieColorPicker value={dieColor} disabled={busy} onChange={save} />
      <div role="alert">{error ? <p class="form-error">{error}</p> : null}</div>
    </section>
  );
}
