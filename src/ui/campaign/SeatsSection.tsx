import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import type { CampaignSummary } from '../../application/campaign/CampaignAccess';
import type {
  Castable,
  Seat,
  SeatController,
  SeatResult,
} from '../../application/campaign/CampaignSeats';
import { healArrival } from '../../application/campaign/healArrival';
import { inviteUrl } from '../../application/campaign/invite';
import { newCharacterFor, suggestedCharacter } from '../../application/campaign/pickCharacter';
import {
  FULL_TABLE_MESSAGE,
  healedMessage,
  pickedMessage,
  seatErrorMessage,
} from '../../application/campaign/seatMessages';
import {
  castableIn,
  isCastable,
  isFreePersonSeat,
  isFull,
  isTakenPersonSeat,
  occupantLabel,
  picksOwnCharacter,
  seatName,
  sitsAtTable,
} from '../../application/campaign/seats';
import { summaryTitle } from '../../application/campaign/summary';
import { appUrl } from '../../application/navigation/paths';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useServices } from '../services/ServicesProvider';
import { InviteBox } from './InviteBox';
import { castGroupId, SeatCast } from './SeatCast';
import { SeatPicker } from './SeatPicker';
import { useCastable } from './useCastable';
import { useSeats } from './useSeats';
import '../pages/characters/sheet/sheet.css';
import '../auth/forms.css';
import './seats.css';

type Confirm = {
  readonly seat: Seat;
  readonly kind: 'release' | 'remove' | 'removeOwn' | 'rise';
};

const CONFIRMS: Record<
  Confirm['kind'],
  { title: (seat: Seat) => string; body: string; label: string }
> = {
  release: {
    title: (seat) => `¿Vaciar la ${seatName(seat).toLowerCase()}?`,
    body: 'Quien se sienta ahí se levantará de la mesa y perderá el acceso a la campaña. Podrás invitar a otra persona.',
    label: 'Sí, vaciar la plaza',
  },
  remove: {
    title: (seat) => `¿Quitar la ${seatName(seat).toLowerCase()}?`,
    body: 'La plaza desaparece y quien se sienta ahí se levanta de la mesa y pierde el acceso a la campaña.',
    label: 'Sí, quitar la plaza',
  },
  removeOwn: {
    title: (seat) => `¿Quitar la ${seatName(seat).toLowerCase()}?`,
    body: 'La plaza desaparece y sus personajes dejan de jugarla. Seguirás dirigiendo la mesa.',
    label: 'Sí, quitar la plaza',
  },
  rise: {
    title: () => '¿Dejar la plaza?',
    body: 'Te levantarás de la plaza y sus personajes dejarán de jugarla. Seguirás dirigiendo la mesa y podrás sentarte de nuevo.',
    label: 'Sí, dejar la plaza',
  },
};

const ROSE_MESSAGE = 'Te has levantado de la plaza. Sigues dirigiendo la mesa.';

const NO_SEATS: readonly Seat[] = [];

const HEADING_ID = 'seats-heading';

/** The seats of a campaign: everybody reads them and who plays what; the gm manages them and casts their characters, and the gm may rise from their own. */
export function SeatsSection({
  campaign,
  changed = 0,
  onChanged,
}: {
  readonly campaign: CampaignSummary;
  /** Changes when another section changed the seats. */
  readonly changed?: number;
  /** Called when this one did. */
  readonly onChanged: () => void;
}) {
  return (
    <section class="section" aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} tabIndex={-1}>
        Plazas
      </h2>
      <Seats campaign={campaign} changed={changed} onChanged={onChanged} />
    </section>
  );
}

function Seats({
  campaign,
  changed,
  onChanged,
}: {
  readonly campaign: CampaignSummary;
  readonly changed: number;
  readonly onChanged: () => void;
}) {
  const { seats: api, characters, profiles } = useServices();
  const { query } = useLocation();
  const { state, reload } = useSeats(api, campaign.id, changed);
  const listed = state.status === 'ready' ? state.seats : NO_SEATS;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [invite, setInvite] = useState<{ seatId: string; token: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const isGm = campaign.role === 'gm';
  const castable = useCastable(api, campaign.id, isGm, listed);
  const title = summaryTitle(campaign);

  useEffect(() => {
    if (error !== null && confirm === null) alert.current?.focus();
  }, [error, confirm]);

  // A busy control is disabled, which drops its focus, and the one pressed may be gone after the
  // change; focus goes back once the dialog has handed it to its opener.
  useEffect(() => {
    if (focusId === null || busy) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId, busy]);

  /** Runs a change; on success says so, reads the seats again and puts the focus back, on failure says why. */
  const act = async <T,>(
    run: () => Promise<SeatResult<T>>,
    done: string,
    { onDone, focus = HEADING_ID }: { onDone?: (value: T) => void; focus?: string | null } = {},
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setStatus('');
    const result = await run();
    if (!result.ok) {
      setBusy(false);
      setError(seatErrorMessage(result.error));
      return false;
    }
    onDone?.(result.value);
    setFocusId(focus);
    setStatus(done);
    await reload();
    onChanged();
    setBusy(false);
    return true;
  };

  if (state.status === 'loading') {
    return (
      <p class="panel" role="status">
        Contando las sillas…
      </p>
    );
  }
  if (state.status === 'failed') {
    return (
      <div class="panel" role="alert">
        <p>{seatErrorMessage(state.error)}</p>
        <button type="button" class="cta" onClick={reload}>
          Reintentar
        </button>
      </div>
    );
  }

  const seats = state.seats;
  const full = isFull(seats);

  const add = (controller: SeatController) =>
    act(
      () => api.addSeat(campaign.id, controller),
      controller === 'ai' ? 'Plaza para la IA añadida.' : 'Plaza para una persona añadida.',
    );

  const invitePerson = (seat: Seat) =>
    act(
      () => api.createInvite(seat.id),
      `Enlace de invitación listo para la ${seatName(seat).toLowerCase()}.`,
      // The link box takes the focus itself.
      { onDone: (token) => setInvite({ seatId: seat.id, token }), focus: null },
    );

  const castActions = (seat: Seat, offered: readonly Castable[]) => {
    const cast = { focus: castGroupId(seat.id) };
    const where = seatName(seat).toLowerCase();
    return {
      disabled: busy,
      options: castableIn(seat, seats, offered),
      createPath: seat.isMe ? newCharacterFor(campaign.id) : null,
      suggested: seat.isMe ? suggestedCharacter(query) : null,
      onAssign: (characterId: string) =>
        act(
          () => api.assignCharacter(seat.id, characterId),
          `Personaje asignado a la ${where}.`,
          cast,
        ),
      onUnassign: (characterId: string, name: string) =>
        act(
          () => api.unassignCharacter(seat.id, characterId),
          `${name} ya no juega en la ${where}.`,
          cast,
        ),
      onPrincipal: (characterId: string, name: string) =>
        act(
          () => api.setPrincipal(seat.id, characterId),
          `${name} es ahora el personaje principal de la ${where}.`,
          cast,
        ),
      onHeal: (characterId: string, name: string) =>
        act(
          () => healArrival({ characters, profiles, seats: api }, seat.id, characterId),
          healedMessage(name),
          cast,
        ),
    };
  };

  const sit = (seat: Seat) =>
    act(() => api.takeSeat(seat.id), `Te has sentado en la ${seatName(seat).toLowerCase()}.`);

  const confirmed = ({ seat, kind }: Confirm) => {
    const closed = () => setConfirm(null);
    if (kind === 'rise') {
      return act(() => api.leaveSeat(seat.id), ROSE_MESSAGE, { onDone: closed });
    }
    return kind === 'release'
      ? act(() => api.releaseSeat(seat.id), `${seatName(seat)} vaciada.`, { onDone: closed })
      : act(() => api.removeSeat(seat.id), `${seatName(seat)} quitada.`, { onDone: closed });
  };

  const remove = (seat: Seat) =>
    isTakenPersonSeat(seat)
      ? setConfirm({ seat, kind: seat.isMe ? 'removeOwn' : 'remove' })
      : act(() => api.removeSeat(seat.id), `${seatName(seat)} quitada.`);

  return (
    <>
      {seats.length === 0 ? <p>Esta mesa aún no tiene plazas.</p> : null}
      {isGm ? (
        <div class="seat-add">
          <button
            type="button"
            class="button"
            disabled={busy || full}
            onClick={() => add('player')}
          >
            Añadir plaza para una persona
          </button>
          <button type="button" class="button" disabled={busy || full} onClick={() => add('ai')}>
            Añadir plaza para la IA
          </button>
          {full ? <p class="form-note">{FULL_TABLE_MESSAGE}</p> : null}
        </div>
      ) : null}
      {isGm && castable.state.status === 'failed' ? (
        <div role="alert">
          <p class="form-error">{seatErrorMessage(castable.state.error)}</p>
          <button type="button" class="button button-quiet" onClick={castable.retry}>
            Reintentar
          </button>
        </div>
      ) : null}
      <ul class="seat-list">
        {seats.map((seat) => {
          const name = seatName(seat);
          return (
            <li key={seat.id} class="seat-item">
              <h3>{name}</h3>
              <p class="seat-occupant">{occupantLabel(seat)}</p>
              {isCastable(seat) ? (
                <SeatCast
                  seat={seat}
                  actions={
                    isGm && castable.state.status === 'ready'
                      ? castActions(seat, castable.state.castable)
                      : null
                  }
                />
              ) : null}
              {picksOwnCharacter(seat, isGm) &&
              (seat.characters.length === 0 || changing === seat.id) ? (
                <SeatPicker
                  campaignId={campaign.id}
                  seat={seat}
                  seats={seats}
                  suggested={suggestedCharacter(query)}
                  busy={busy}
                  onCancel={seat.characters.length === 0 ? null : () => setChanging(null)}
                  onPick={async (characterId, characterName) => {
                    const picked = await act(
                      () => api.pickCharacter(seat.id, characterId),
                      pickedMessage(characterName),
                      { focus: castGroupId(seat.id) },
                    );
                    if (picked) setChanging(null);
                    else await reload();
                  }}
                />
              ) : null}
              <div class="seat-actions">
                {isGm && isFreePersonSeat(seat) ? (
                  <button
                    type="button"
                    class="button"
                    disabled={busy}
                    onClick={() => invitePerson(seat)}
                  >
                    Invitar <span class="visually-hidden">a la {name.toLowerCase()}</span>
                  </button>
                ) : null}
                {isGm && isFreePersonSeat(seat) && !sitsAtTable(seats) ? (
                  <button type="button" class="button" disabled={busy} onClick={() => sit(seat)}>
                    Sentarme aquí <span class="visually-hidden">en la {name.toLowerCase()}</span>
                  </button>
                ) : null}
                {isGm && isTakenPersonSeat(seat) && !seat.isMe ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={busy}
                    onClick={() => setConfirm({ seat, kind: 'release' })}
                  >
                    Vaciar plaza <span class="visually-hidden">{seat.position}</span>
                  </button>
                ) : null}
                {isGm ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={busy}
                    onClick={() => remove(seat)}
                  >
                    Quitar plaza <span class="visually-hidden">{seat.position}</span>
                  </button>
                ) : null}
                {picksOwnCharacter(seat, isGm) &&
                seat.characters.length > 0 &&
                changing !== seat.id ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={busy}
                    onClick={() => setChanging(seat.id)}
                  >
                    Cambiar de personaje
                  </button>
                ) : null}
                {seat.isMe && isGm ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={busy}
                    onClick={() => setConfirm({ seat, kind: 'rise' })}
                  >
                    Dejar la plaza
                  </button>
                ) : null}
              </div>
              {invite?.seatId === seat.id && isFreePersonSeat(seat) ? (
                <InviteBox
                  seatLabel={name}
                  campaignTitle={title}
                  url={inviteUrl(appUrl(window.location.origin), invite.token)}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      <div role="alert">
        {error !== null && confirm === null ? (
          <p class="form-error" tabIndex={-1} ref={alert}>
            {error}
          </p>
        ) : null}
      </div>
      <div role="status">{status ? <p class="form-status">{status}</p> : null}</div>
      {confirm ? (
        <ConfirmDialog
          id="seat-confirm"
          title={CONFIRMS[confirm.kind].title(confirm.seat)}
          body={CONFIRMS[confirm.kind].body}
          confirmLabel={CONFIRMS[confirm.kind].label}
          cancelLabel="Cancelar"
          busy={busy}
          error={error}
          onConfirm={() => confirmed(confirm)}
          onCancel={() => {
            setConfirm(null);
            setError(null);
          }}
        />
      ) : null}
    </>
  );
}
