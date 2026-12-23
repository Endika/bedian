import type { RollMessage } from '../../../application/dice/RollMessage';
import { DiceSettings } from '../../dice/DiceSettings';
import { DiceTray } from '../../dice/DiceTray';
import { RollLog } from '../../dice/RollLog';
import type { useTableRolls } from '../../dice/useTableRolls';
import type { useTableSettings } from './useTableSettings';

type Props = {
  campaignId: string;
  settingsPath: string;
  settings: ReturnType<typeof useTableSettings>;
  rolls: ReturnType<typeof useTableRolls>;
  whoOf(roll: RollMessage): string;
};

/** The dice of the table, with their settings and the detail of what was rolled. */
export function Rolling({ campaignId, settingsPath, settings, rolls, whoOf }: Props) {
  const { role, allowPhysicalDice } = settings;
  const isGm = role === 'gm';
  return (
    <>
      <DiceTray
        campaignId={campaignId}
        isGm={isGm}
        allowPhysical={allowPhysicalDice}
        {...rolls.tray}
      >
        <DiceSettings
          role={role}
          settingsPath={settingsPath}
          allowPhysical={allowPhysicalDice}
          saving={settings.saving}
          error={settings.error}
          onToggle={settings.togglePhysical}
        />
      </DiceTray>
      <details class="chat-roll-detail">
        <summary>Detalle de las tiradas</summary>
        {rolls.revealError ? (
          <p class="form-error" role="alert">
            {rolls.revealError}
          </p>
        ) : null}
        <RollLog
          rolls={rolls.log}
          whoOf={whoOf}
          secrets={rolls.secrets}
          isGm={isGm}
          onReveal={rolls.reveal}
        />
      </details>
    </>
  );
}
