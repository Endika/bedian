import { useEffect, useState } from 'preact/hooks';
import { UNCONFIGURED_MESSAGE } from '../../application/auth/messages';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { firstSides } from '../../application/dice/quickRolls';
import type { RollMessage } from '../../application/dice/RollMessage';
import { withBase } from '../../application/navigation/paths';
import { SRD_MECHANICS_ID } from '../../domain/mechanics/mechanicsIds';
import { useProfile } from '../auth/ProfileProvider';
import { useSessionState } from '../auth/SessionProvider';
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
  const { campaigns } = useServices();
  const { displayName } = useProfile();
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [shakeSides, setShakeSides] = useState(20);
  const [active, setActive] = useState<RollMessage | null>(null);
  const [log, setLog] = useState<readonly RollMessage[]>([]);

  useEffect(() => {
    let cancelled = false;
    campaigns.ensureSandbox(SRD_MECHANICS_ID).then((result) => {
      if (cancelled) return;
      if (result.ok) setCampaignId(result.value.id);
      else setError(campaignErrorMessage(result.error));
    });
    return () => {
      cancelled = true;
    };
  }, [campaigns]);

  // The log holds only the rolls this person made in this session.
  const whoOf = () => displayName ?? YOU;

  const settle = (roll: RollMessage) => {
    setLog((rolls) => [roll, ...rolls.filter((known) => known.id !== roll.id)]);
    setPhase('idle');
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
        <DieStage
          roll={phase === 'waiting' ? null : active}
          waiting={phase === 'waiting'}
          waitingSides={shakeSides}
          onSettled={() => active && settle(active)}
        />
        <DiceTray
          campaignId={campaignId}
          disabled={phase !== 'idle'}
          onStart={(spec) => {
            setActive(null);
            setShakeSides(firstSides(spec));
            setPhase('waiting');
          }}
          onResult={(roll) => {
            setActive(roll);
            setPhase('animating');
          }}
          onFail={() => {
            setActive(null);
            setPhase('idle');
          }}
        />
      </div>
      <RollLog rolls={log} whoOf={whoOf} />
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
