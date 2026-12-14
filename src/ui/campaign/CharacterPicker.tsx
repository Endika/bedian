import { UNKNOWN_MESSAGE } from '../../application/auth/messages';
import type { Seat } from '../../application/campaign/CampaignSeats';
import { campaignErrorMessage } from '../../application/campaign/messages';
import { characterChoices, NO_CHARACTER_LABEL } from '../../application/campaign/seats';
import type { CharacterSummary } from '../../application/character/CharacterRepository';
import { characterErrorMessage } from '../../application/character/messages';
import { useLoad } from '../pages/compendium/useLoad';
import { useServices } from '../services/ServicesProvider';

type Owned =
  | {
      readonly ok: true;
      readonly characters: readonly CharacterSummary[];
      readonly profileId: string;
    }
  | { readonly ok: false; readonly message: string };

export const pickerId = (seatId: string) => `seat-${seatId}-character`;

/** Where the person in a seat chooses which of their characters plays it: only those of the table's ruleset. */
export function CharacterPicker({
  seat,
  campaignId,
  disabled,
  onPick,
}: {
  readonly seat: Seat;
  readonly campaignId: string;
  readonly disabled: boolean;
  readonly onPick: (characterId: string | null) => void;
}) {
  const { characters, campaigns } = useServices();
  const { state, retry } = useLoad(async (): Promise<Owned> => {
    const owned = await characters.list();
    if (!owned.ok) return { ok: false, message: characterErrorMessage(owned.error) };
    const joined = await campaigns.exportAll();
    if (!joined.ok) return { ok: false, message: campaignErrorMessage(joined.error) };
    const profileId = joined.value.find(({ id }) => id === campaignId)?.profileId ?? '';
    return { ok: true, characters: owned.value.characters, profileId };
  }, [characters, campaigns, campaignId]);

  if (state.status === 'loading') return <p role="status">Buscando tus fichas…</p>;
  const loaded =
    state.status === 'ready' ? state.data : { ok: false as const, message: UNKNOWN_MESSAGE };
  if (!loaded.ok) {
    return (
      <div role="alert">
        <p class="form-error">{loaded.message}</p>
        <button type="button" class="button button-quiet" onClick={retry}>
          Reintentar
        </button>
      </div>
    );
  }
  const choices = characterChoices(seat, loaded.characters, loaded.profileId);
  const id = pickerId(seat.id);
  return (
    <div class="field">
      <label for={id}>Elegir ficha</label>
      <select
        class="control"
        id={id}
        value={seat.characterId ?? ''}
        disabled={disabled}
        onChange={(event) => onPick(event.currentTarget.value || null)}
      >
        <option value="">{NO_CHARACTER_LABEL}</option>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </select>
    </div>
  );
}
