import { useRef, useState } from 'preact/hooks';
import {
  type EndingProposal,
  endAdventure,
  MAX_ENDING_XP,
  proposeEnding,
} from '../../application/campaign/play/endAdventure';
import { counted } from '../../application/shared/plural';
import { useModal } from '../layout/useModal';
import { NumberField } from '../pages/characters/sheet/NumberField';
import { useServices } from '../services/ServicesProvider';
import './sessions.css';

const LABEL = 'Terminar la aventura';
const names = new Intl.ListFormat('es', { type: 'conjunction' });

function EndingDialog({
  proposal: { party, beaten, forCreatures, forFinishing },
  busy,
  error,
  onEnd,
  onCancel,
}: {
  proposal: EndingProposal;
  busy: boolean;
  error: string | null;
  onEnd(xp: number): void;
  onCancel(): void;
}) {
  const [xp, setXp] = useState(forCreatures + forFinishing);
  const cancel = useRef<HTMLButtonElement>(null);
  const { box, onKeyDown } = useModal(cancel, onCancel);
  return (
    <div class="dialog-backdrop">
      <div
        ref={box}
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ending-title"
        onKeyDown={onKeyDown}
      >
        <h2 id="ending-title">¿{LABEL}?</h2>
        <p>
          {names.format(party)} {party.length === 1 ? 'recibirá' : 'recibirán'} la experiencia y
          quedará dicho en el chat. Si hay una sesión en curso, se cierra.
        </p>
        <ul>
          <li>
            Por {counted(beaten, 'criatura vencida', 'criaturas vencidas')}: {forCreatures} PX
          </li>
          <li>Por llegar al final: {forFinishing} PX</li>
        </ul>
        <NumberField
          id="ending-xp"
          label="PX para cada personaje"
          value={xp}
          min={0}
          max={MAX_ENDING_XP}
          onCommit={setXp}
        />
        {error === null ? null : (
          <p class="form-error" role="alert">
            {error}
          </p>
        )}
        <div class="dialog-actions">
          <button type="button" class="button button-quiet" ref={cancel} onClick={onCancel}>
            Seguir jugando
          </button>
          <button type="button" class="button" disabled={busy} onClick={() => onEnd(xp)}>
            {busy ? 'Terminando…' : LABEL}
          </button>
        </div>
      </div>
    </div>
  );
}

/** For whoever runs the table: ends its adventure, with the same experience for everybody, suggested and theirs to change. */
export function EndAdventure({
  campaignId,
  actions,
  onEnded,
}: {
  campaignId: string;
  actions: boolean;
  onEnded(): void;
}) {
  const services = useServices();
  const [proposal, setProposal] = useState<EndingProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);

  const ask = async () => {
    setError(null);
    setEnded(false);
    setBusy(true);
    const proposed = await proposeEnding(services, campaignId);
    setBusy(false);
    if (proposed.ok) setProposal(proposed.value);
    else setError(proposed.message);
  };

  const end = async (xp: number) => {
    setError(null);
    setBusy(true);
    const message = await endAdventure(services, campaignId, xp);
    setBusy(false);
    setError(message);
    if (message !== null) return;
    setProposal(null);
    setEnded(true);
    onEnded();
  };

  return (
    <div class="session-control">
      {actions ? (
        <button
          type="button"
          class="button button-quiet"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => void ask()}
        >
          {LABEL}
        </button>
      ) : null}
      <p class="session-status" role="status">
        {ended ? 'Aventura terminada. Las fichas dicen quién puede subir de nivel.' : ''}
      </p>
      {error !== null && proposal === null ? (
        <p class="form-error session-error" role="alert">
          {error}
        </p>
      ) : null}
      {proposal === null ? null : (
        <EndingDialog
          proposal={proposal}
          busy={busy}
          error={error}
          onEnd={(xp) => void end(xp)}
          onCancel={() => {
            setError(null);
            setProposal(null);
          }}
        />
      )}
    </div>
  );
}
