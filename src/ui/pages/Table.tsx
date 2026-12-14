import { useEffect, useState } from 'preact/hooks';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { diceErrorMessage } from '../../application/dice/messages';
import { firstSides } from '../../application/dice/quickRolls';
import {
  isOpen,
  type OpenRoll,
  type RollMessage,
  type RollSecret,
} from '../../application/dice/RollMessage';
import { withBase } from '../../application/navigation/paths';
import { useProfile } from '../auth/ProfileProvider';
import { useSessionState } from '../auth/SessionProvider';
import { useSandbox } from '../campaign/useSandbox';
import { DiceTray } from '../dice/DiceTray';
import { DieStage } from '../dice/DieStage';
import { RollLog } from '../dice/RollLog';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import '../dice/dice.css';

const TITLE = 'Mesa';
const LEAD =
  'Tira los dados y deja constancia: cada tirada la decide el servidor, no el dado de la pantalla.';
const YOU = 'Tú';

type Phase = 'idle' | 'waiting' | 'animating';

function Seat() {
  const { campaigns, dice } = useServices();
  const { displayName } = useProfile();
  const { campaignId, error } = useSandbox();
  const [role, setRole] = useState<CampaignRole | null>(null);
  const isGm = role === 'gm';
  const [phase, setPhase] = useState<Phase>('idle');
  const [shakeSides, setShakeSides] = useState(20);
  const [active, setActive] = useState<OpenRoll | null>(null);
  const [log, setLog] = useState<readonly RollMessage[]>([]);
  const [secrets, setSecrets] = useState<Readonly<Record<string, RollSecret>>>({});
  const [revealError, setRevealError] = useState<string | null>(null);
  const [allowPhysical, setAllowPhysical] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    campaigns.getSettings(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setAllowPhysical(result.value.allowPhysicalDice);
        setRole(result.value.role);
      } else setSettingsError(campaignErrorMessage(result.error));
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns, campaignId]);

  const togglePhysical = async (id: string, allowed: boolean) => {
    if (savingSettings) return;
    setSettingsError(null);
    setSavingSettings(true);
    const result = await campaigns.setPhysicalDice(id, allowed);
    setSavingSettings(false);
    if (result.ok) setAllowPhysical(result.value.allowPhysicalDice);
    else setSettingsError(campaignErrorMessage(result.error));
  };

  // The log holds only the rolls this person made in this session.
  const whoOf = () => displayName ?? YOU;

  const settle = (roll: RollMessage) => {
    setLog((rolls) => [roll, ...rolls.filter((known) => known.id !== roll.id)]);
    setPhase('idle');
  };

  // A sealed roll is never thrown on the stage, which would draw its real face: the roller reads
  // the result from the secret, and everyone else only sees the sealed card.
  const keepSealed = async (roll: RollMessage) => {
    const secret = await dice.readSecret(roll.id);
    if (secret.ok && secret.value) {
      const kept = secret.value;
      setSecrets((known) => ({ ...known, [roll.id]: kept }));
    }
    settle(roll);
  };

  const reveal = async (roll: RollMessage) => {
    setRevealError(null);
    const revealed = await dice.reveal(roll.id);
    if (revealed.ok) {
      setLog((rolls) => rolls.map((known) => (known.id === roll.id ? revealed.value : known)));
    } else {
      setRevealError(diceErrorMessage(revealed.error));
    }
  };

  if (error) {
    return (
      <p class="panel" role="alert">
        {error}
      </p>
    );
  }

  if (!campaignId)
    return (
      <p class="panel" role="status">
        Preparando la mesa…
      </p>
    );

  return (
    <div class="table-layout">
      <div class="table-main">
        {isGm ? (
          <p class="dice-settings">
            <a href={withBase('/mesa/ajustes')}>Ajustes de la mesa</a>
          </p>
        ) : null}
        <div class="dice-settings">
          {isGm ? (
            <label>
              <input
                type="checkbox"
                checked={allowPhysical}
                aria-disabled={savingSettings ? 'true' : undefined}
                onChange={(event) => togglePhysical(campaignId, event.currentTarget.checked)}
              />{' '}
              Permitir dados físicos en esta mesa
            </label>
          ) : null}
          {role === 'player' ? (
            <p class="form-note">
              {allowPhysical
                ? 'En esta mesa se aceptan dados físicos.'
                : 'En esta mesa solo cuentan los dados del servidor.'}
            </p>
          ) : null}
          {settingsError ? (
            <p class="form-error" role="alert">
              {settingsError}
            </p>
          ) : null}
        </div>
        <DieStage
          roll={phase === 'waiting' ? null : active}
          waiting={phase === 'waiting'}
          waitingSides={shakeSides}
          onSettled={() => active && settle(active)}
        />
        <DiceTray
          campaignId={campaignId}
          isGm={isGm}
          allowPhysical={allowPhysical}
          disabled={phase !== 'idle'}
          onStart={(spec) => {
            setActive(null);
            setShakeSides(firstSides(spec));
            setPhase('waiting');
          }}
          onResult={(roll) => {
            if (roll.source === 'physical') {
              // Real dice have nothing to throw: the log card is the whole answer.
              setActive(null);
              settle(roll);
            } else if (isOpen(roll)) {
              setActive(roll);
              setPhase('animating');
            } else {
              setActive(null);
              keepSealed(roll);
            }
          }}
          onFail={() => {
            setActive(null);
            setPhase('idle');
          }}
        />
      </div>
      <div>
        {revealError ? (
          <p class="form-error" role="alert">
            {revealError}
          </p>
        ) : null}
        <RollLog rolls={log} whoOf={whoOf} secrets={secrets} isGm={isGm} onReveal={reveal} />
      </div>
    </div>
  );
}

export function Table() {
  const { features } = useServices();
  const { session, ready } = useSessionState();

  if (!features.accounts) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel" role="status">
          {UNCONFIGURED_MESSAGE}
        </p>
      </>
    );
  }

  if (!ready) return <PageHeader title={TITLE} />;

  if (!session) {
    return (
      <>
        <PageHeader title={TITLE} />
        <p class="panel">
          La puerta está cerrada: <a href={withBase('/entrar')}>entra primero</a> para sentarte a la
          mesa.
        </p>
      </>
    );
  }

  return (
    <>
      <PageHeader title={TITLE} lead={LEAD} />
      <Seat />
    </>
  );
}
