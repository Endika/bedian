import { useState } from 'preact/hooks';
import {
  END_CONFIRM,
  END_DETAIL,
  END_KEEP,
  END_TITLE,
  ENDING,
} from '../../application/combat/combatTexts';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';

type Props = {
  /** Ends the combat; says what went wrong, or null when it ended. */
  onEnd(): Promise<string | null>;
  onClose(): void;
};

/** Asks the game master to confirm the end of the combat. */
export function CombatEndDialog({ onEnd, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const failed = await onEnd();
    setBusy(false);
    setError(failed);
  };

  return (
    <ConfirmDialog
      id="combat-end"
      title={END_TITLE}
      body={END_DETAIL}
      confirmLabel={busy ? ENDING : END_CONFIRM}
      cancelLabel={END_KEEP}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={onClose}
    />
  );
}
