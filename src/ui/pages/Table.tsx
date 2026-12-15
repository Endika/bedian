import { useEffect, useRef, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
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
import { mayReadSecret, mergeTableLog } from '../../application/dice/tableLog';
import { withBase } from '../../application/navigation/paths';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { useProfile } from '../auth/ProfileProvider';
import { useSessionState } from '../auth/SessionProvider';
import { TableBoard } from '../board/TableBoard';
import { useRefreshWhileVisible } from '../board/useRefreshWhileVisible';
import { useSeats } from '../board/useSeats';
import { useSandbox } from '../campaign/useSandbox';
import { CopilotPanel } from '../copilot/CopilotPanel';
import { NarrationLog } from '../copilot/NarrationLog';
import { DiceTray } from '../dice/DiceTray';
import { DieStage } from '../dice/DieStage';
import { RollLog } from '../dice/RollLog';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import '../board/tableBoard.css';
import '../dice/dice.css';

const TITLE = 'Mesa';
const LEAD =
  'Tira los dados y deja constancia: cada tirada la decide el servidor, no el dado de la pantalla.';
const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';
const LOG_REFRESH_MS = 5000;

type Phase = 'idle' | 'waiting' | 'animating';

type SeatProps = { campaignId: string; settingsPath: string; userId: string };

function Seat({ campaignId, settingsPath, userId }: SeatProps) {
  const { campaigns, dice } = useServices();
  const { displayName } = useProfile();
  const [role, setRole] = useState<CampaignRole | null>(null);
  const [gmMode, setGmMode] = useState<GmMode | null>(null);
  const [turns, setTurns] = useState(0);
  const isGm = role === 'gm';
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [shakeSides, setShakeSides] = useState(20);
  const [active, setActive] = useState<OpenRoll | null>(null);
  const [log, setLog] = useState<readonly RollMessage[]>([]);
  const [secrets, setSecrets] = useState<Readonly<Record<string, RollSecret>>>({});
  const secretsRef = useRef<Readonly<Record<string, RollSecret>>>({});
  const [revealError, setRevealError] = useState<string | null>(null);
  const [allowPhysical, setAllowPhysical] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    campaigns.getSettings(campaignId).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setAllowPhysical(result.value.allowPhysicalDice);
        setRole(result.value.role);
        setGmMode(result.value.gmMode);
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

  const seats = useSeats(campaignId, true, LOG_REFRESH_MS);
  const whoOf = (roll: RollMessage) =>
    roll.actorId === userId
      ? (displayName ?? YOU)
      : (seats.find((seat) => seat.userId === roll.actorId)?.displayName ?? SOMEONE);

  // Everyone's rolls, so a roll the gm reveals reaches the whole table; the secrets this person may read come with them.
  // While a die is in the air the list waits: it would write the result into the log before it lands.
  const refreshLog = async () => {
    if (phaseRef.current !== 'idle') return;
    const listed = await dice.listTable(campaignId);
    if (!listed.ok || phaseRef.current !== 'idle') return;
    setLog((held) => mergeTableLog(held, listed.value, userId));
    const unread = listed.value.filter(
      (roll) => !secretsRef.current[roll.id] && mayReadSecret(roll, userId, isGm),
    );
    for (const roll of unread) {
      const secret = await dice.readSecret(roll.id);
      if (secret.ok && secret.value) {
        const kept = secret.value;
        secretsRef.current = { ...secretsRef.current, [roll.id]: kept };
        setSecrets(secretsRef.current);
      }
    }
  };
  useEffect(() => {
    refreshLog();
  }, [campaignId, isGm]);
  useRefreshWhileVisible(refreshLog, LOG_REFRESH_MS);

  const settle = (roll: RollMessage) => {
    setLog((rolls) => mergeTableLog(rolls, [roll], userId));
    setPhase('idle');
    setTurns((count) => count + 1);
  };

  // A sealed roll is never thrown on the stage, which would draw its real face: the roller reads
  // the result from the secret, and everyone else only sees the sealed card.
  const keepSealed = async (roll: RollMessage) => {
    const secret = await dice.readSecret(roll.id);
    if (secret.ok && secret.value) {
      const kept = secret.value;
      secretsRef.current = { ...secretsRef.current, [roll.id]: kept };
      setSecrets(secretsRef.current);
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

  return (
    <div class="table-stage">
      <section class="table-board-area" aria-label="Tablero">
        <TableBoard
          campaignId={campaignId}
          role={role}
          userId={userId}
          gmMode={gmMode}
          turns={turns}
        />
      </section>
      <NarrationLog campaignId={campaignId} isGm={isGm} />
      {isGm && gmMode === 'copiloto' ? <CopilotPanel campaignId={campaignId} /> : null}
      <details class="table-dice" open={!isGm}>
        <summary>Dados y tiradas</summary>
        <div class="table-layout">
          <div class="table-main">
            {isGm ? (
              <p class="dice-settings">
                <a href={withBase(settingsPath)}>Ajustes de la mesa</a>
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
      </details>
    </div>
  );
}

/** The test table of the person, which has to be opened before there is a campaign to sit at. */
function SandboxSeat({ userId }: { userId: string }) {
  const { campaignId, error } = useSandbox();
  if (error) {
    return (
      <p class="panel" role="alert">
        {error}
      </p>
    );
  }
  if (!campaignId) {
    return (
      <p class="panel" role="status">
        Preparando la mesa…
      </p>
    );
  }
  return <Seat campaignId={campaignId} settingsPath="/mesa/ajustes" userId={userId} />;
}

export function Table() {
  const { features } = useServices();
  const { id } = useRoute().params as { id?: string };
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
      <div class="table-header">
        <PageHeader title={TITLE} lead={LEAD} />
      </div>
      {id ? (
        <Seat
          key={id}
          campaignId={id}
          settingsPath={`/campanas/${id}/ajustes`}
          userId={session.userId}
        />
      ) : (
        <SandboxSeat userId={session.userId} />
      )}
    </>
  );
}
