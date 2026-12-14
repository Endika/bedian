import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import type { CampaignSummary } from '../../application/campaign/CampaignAccess';
import type { Seat, SeatController, SeatResult } from '../../application/campaign/CampaignSeats';
import { inviteUrl } from '../../application/campaign/invite';
import { FULL_TABLE_MESSAGE, seatErrorMessage } from '../../application/campaign/seatMessages';
import {
  characterLabel,
  isFreePersonSeat,
  isFull,
  isTakenPersonSeat,
  occupantLabel,
  seatName,
} from '../../application/campaign/seats';
import { summaryTitle } from '../../application/campaign/summary';
import { appUrl, withBase } from '../../application/navigation/paths';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useServices } from '../services/ServicesProvider';
import { CharacterPicker, pickerId } from './CharacterPicker';
import { setFlash } from './flash';
import { InviteBox } from './InviteBox';
import { useSeats } from './useSeats';
import '../pages/characters/sheet/sheet.css';
import '../auth/forms.css';
import './seats.css';

const LEFT_MESSAGE = 'Has dejado la plaza. Para volver a esa mesa necesitarás otra invitación.';

type Confirm = { readonly seat: Seat; readonly kind: 'release' | 'remove' | 'leave' };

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
  leave: {
    title: () => '¿Dejar la plaza?',
    body: 'Te levantarás de la mesa y perderás el acceso a esta campaña. Para volver necesitarás otra invitación.',
    label: 'Sí, dejar la plaza',
  },
};

const HEADING_ID = 'seats-heading';

/** The seats of a campaign: everybody reads them; the gm manages them and whoever sits in one picks a character or leaves. */
export function SeatsSection({ campaign }: { readonly campaign: CampaignSummary }) {
  return (
    <section class="section" aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} tabIndex={-1}>
        Plazas
      </h2>
      <Seats campaign={campaign} />
    </section>
  );
}

function Seats({ campaign }: { readonly campaign: CampaignSummary }) {
  const { seats: api } = useServices();
  const { route } = useLocation();
  const { state, reload } = useSeats(api, campaign.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [invite, setInvite] = useState<{ seatId: string; token: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const isGm = campaign.role === 'gm';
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

  const pick = (seat: Seat, characterId: string | null) =>
    act(
      () => api.setSeatCharacter(seat.id, characterId),
      characterId === null ? 'La plaza se queda sin ficha.' : 'Ficha elegida.',
      { focus: pickerId(seat.id) },
    );

  const confirmed = ({ seat, kind }: Confirm) => {
    const closed = () => setConfirm(null);
    if (kind === 'leave') {
      return act(() => api.leaveSeat(seat.id), LEFT_MESSAGE, {
        onDone: () => {
          setFlash(LEFT_MESSAGE);
          closed();
          route(withBase('/campanas'));
        },
      });
    }
    return kind === 'release'
      ? act(() => api.releaseSeat(seat.id), `${seatName(seat)} vaciada.`, { onDone: closed })
      : act(() => api.removeSeat(seat.id), `${seatName(seat)} quitada.`, { onDone: closed });
  };

  const remove = (seat: Seat) =>
    isTakenPersonSeat(seat)
      ? setConfirm({ seat, kind: 'remove' })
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
      <ul class="seat-list">
        {seats.map((seat) => {
          const name = seatName(seat);
          const character = characterLabel(seat);
          return (
            <li key={seat.id} class="seat-item">
              <h3>{name}</h3>
              <p class="seat-occupant">{occupantLabel(seat)}</p>
              {character === null ? null : <p class="seat-character">{character}</p>}
              {seat.isMe ? (
                <CharacterPicker
                  seat={seat}
                  campaignId={campaign.id}
                  disabled={busy}
                  onPick={(characterId) => pick(seat, characterId)}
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
                {isGm && isTakenPersonSeat(seat) ? (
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
                {seat.isMe ? (
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={busy}
                    onClick={() => setConfirm({ seat, kind: 'leave' })}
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
