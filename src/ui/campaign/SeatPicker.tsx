import { useState } from 'preact/hooks';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { newCharacterFor } from '../../application/campaign/pickCharacter';
import {
  PICK_CREATE,
  PICK_LEAD,
  PICK_LOAD_ERROR,
  PICK_NONE,
  PICK_TITLE,
} from '../../application/campaign/seatMessages';
import { pickableIn } from '../../application/campaign/seats';
import { listModel } from '../../application/character/sheet/listModel';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';

/** Where the person in a seat with no character picks one of their own sheets, or goes to make one. */
export function SeatPicker({
  campaignId,
  seats,
  suggested,
  busy,
  onPick,
}: {
  readonly campaignId: string;
  readonly seats: readonly Seat[];
  /** The character to have chosen when it opens, if it is still free. */
  readonly suggested: string | null;
  readonly busy: boolean;
  readonly onPick: (characterId: string, name: string) => void;
}) {
  const { characters, profiles } = useServices();
  const { state, retry } = useLoad(async () => {
    const profile = await profiles.load();
    return { profile, listing: await characters.list() };
  }, [characters, profiles]);
  const [chosen, setChosen] = useState<string | null>(suggested);

  if (state.status === 'failed' || (state.status === 'ready' && !state.data.listing.ok)) {
    return (
      <div role="alert">
        <p class="form-error">{PICK_LOAD_ERROR}</p>
        <button type="button" class="button button-quiet" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  if (state.status === 'loading' || !state.data.listing.ok) {
    return <p role="status">Abriendo tus fichas…</p>;
  }
  const { profile, listing } = state.data;
  const rows = pickableIn(
    listModel(
      {
        ...listing.value,
        characters: listing.value.characters.filter((c) => c.profileId === profile.id),
      },
      profile,
    ).rows,
    seats,
  );
  const selected = rows.find(({ id }) => id === chosen);

  return (
    <fieldset class="seat-pick">
      <legend>{PICK_TITLE}</legend>
      <p class="form-note">{PICK_LEAD}</p>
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
                  checked={row.id === chosen}
                  disabled={busy}
                  onChange={() => setChosen(row.id)}
                />
                <label for={id}>
                  <span class="pick-name">{row.name}</span>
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
      </div>
    </fieldset>
  );
}
