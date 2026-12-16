import { useState } from 'preact/hooks';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { newCharacterFor } from '../../application/campaign/pickCharacter';
import {
  CHANGE_LEAD,
  CHANGE_TITLE,
  PICK_CANCEL,
  PICK_CREATE,
  PICK_CURRENT,
  PICK_LEAD,
  PICK_LOAD_ERROR,
  PICK_NONE,
  PICK_TITLE,
} from '../../application/campaign/seatMessages';
import { pickableIn, principalOf } from '../../application/campaign/seats';
import { listModel } from '../../application/character/sheet/listModel';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';

/**
 * Where the person in a seat picks one of their own sheets for it, or goes to make one. With a
 * character already playing it is a change, which `onCancel` leaves.
 */
export function SeatPicker({
  campaignId,
  seat,
  seats,
  suggested,
  busy,
  onPick,
  onCancel,
}: {
  readonly campaignId: string;
  readonly seat: Seat;
  readonly seats: readonly Seat[];
  /** The character to have chosen when it opens, if it is still free. */
  readonly suggested: string | null;
  readonly busy: boolean;
  readonly onPick: (characterId: string, name: string) => void;
  readonly onCancel: (() => void) | null;
}) {
  const { characters, profiles } = useServices();
  const { state, retry } = useLoad(async () => {
    const profile = await profiles.load();
    return { profile, listing: await characters.list() };
  }, [characters, profiles]);
  const current = principalOf(seat)?.id ?? null;
  const [chosen, setChosen] = useState<string | null>(suggested);

  if (state.status === 'loading') {
    return <p role="status">Abriendo tus fichas…</p>;
  }
  if (state.status === 'failed' || !state.data.listing.ok) {
    return (
      <div role="alert">
        <p class="form-error">{PICK_LOAD_ERROR}</p>
        <button type="button" class="button button-quiet" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  const { profile, listing } = state.data;
  const mine = listing.value.characters.filter(({ profileId }) => profileId === profile.id);
  const rows = pickableIn(
    listModel({ ...listing.value, characters: mine }, profile).rows,
    seat,
    seats,
  );
  const selected = rows.find(({ id }) => id === chosen && id !== current);

  return (
    <fieldset class="seat-pick">
      <legend>{current === null ? PICK_TITLE : CHANGE_TITLE}</legend>
      <p class="form-note">{current === null ? PICK_LEAD : CHANGE_LEAD}</p>
      {rows.length === 0 ? (
        <p class="form-note">{PICK_NONE}</p>
      ) : (
        <ul class="pick-list">
          {rows.map((row) => {
            const id = `pick-${row.id}`;
            return (
              <li key={row.id} class="pick-item">
                <input
                  type="radio"
                  name={`pick-${campaignId}`}
                  id={id}
                  checked={row.id === (chosen ?? current)}
                  disabled={busy}
                  onChange={() => setChosen(row.id)}
                />
                <label for={id}>
                  <span class="pick-name">
                    {row.name}
                    {row.id === current ? ` ${PICK_CURRENT}` : ''}
                  </span>
                  <span class="pick-line">
                    {row.line} · Nivel {row.level}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <div class="seat-actions">
        {selected ? (
          <button
            type="button"
            class="button"
            disabled={busy}
            onClick={() => onPick(selected.id, selected.name)}
          >
            Elegir a {selected.name}
          </button>
        ) : null}
        <a class="button button-quiet" href={newCharacterFor(campaignId)}>
          {PICK_CREATE}
        </a>
        {onCancel ? (
          <button type="button" class="button button-quiet" disabled={busy} onClick={onCancel}>
            {PICK_CANCEL}
          </button>
        ) : null}
      </div>
    </fieldset>
  );
}
