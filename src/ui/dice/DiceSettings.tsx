import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { withBase } from '../../application/navigation/paths';

type Props = {
  role: CampaignRole | null;
  settingsPath: string;
  allowPhysical: boolean;
  saving: boolean;
  error: string | null;
  onToggle(allowed: boolean): void;
};

/** What the table decides about its dice: the gm changes it, the players are told how it is. */
export function DiceSettings({
  role,
  settingsPath,
  allowPhysical,
  saving,
  error,
  onToggle,
}: Props) {
  const isGm = role === 'gm';
  return (
    <div class="dice-settings">
      {isGm ? (
        <>
          <p>
            <a href={withBase(settingsPath)}>Ajustes de la mesa</a>
          </p>
          <label>
            <input
              type="checkbox"
              checked={allowPhysical}
              aria-disabled={saving ? 'true' : undefined}
              onChange={(event) => onToggle(event.currentTarget.checked)}
            />{' '}
            Permitir dados físicos en esta mesa
          </label>
        </>
      ) : null}
      {role === 'player' ? (
        <p class="form-note">
          {allowPhysical
            ? 'En esta mesa se aceptan dados físicos.'
            : 'En esta mesa solo cuentan los dados del servidor.'}
        </p>
      ) : null}
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
