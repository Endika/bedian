import { useState } from 'preact/hooks';
import type { Castable, Seat } from '../../application/campaign/CampaignSeats';
import { seatName } from '../../application/campaign/seats';
import { SearchCombobox } from '../search/SearchCombobox';

export const castGroupId = (seatId: string) => `seat-${seatId}-cast`;

const NO_CHARACTERS_LABEL = 'Sin ficha';
const NOTHING_TO_ADD =
  'No quedan fichas por asignar en esta plaza. Cada persona crea las suyas en Personajes.';

export type CastActions = {
  readonly disabled: boolean;
  readonly options: readonly Castable[];
  readonly onAssign: (characterId: string) => void;
  readonly onUnassign: (characterId: string, name: string) => void;
  readonly onPrincipal: (characterId: string, name: string) => void;
};

/**
 * The characters that play a seat, the principal marked in words and not only by position. Everyone
 * reads them; the gm, who is the only one to cast, also gets the controls in `actions`.
 */
export function SeatCast({
  seat,
  actions,
}: {
  readonly seat: Seat;
  readonly actions: CastActions | null;
}) {
  const label = `Personajes de la ${seatName(seat).toLowerCase()}`;
  return (
    <fieldset class="seat-cast" id={castGroupId(seat.id)} tabIndex={-1}>
      <legend class="visually-hidden">{label}</legend>
      {seat.characters.length === 0 ? (
        <p class="seat-character">{NO_CHARACTERS_LABEL}</p>
      ) : (
        <ul class="cast-list">
          {seat.characters.map(({ id, name, principal }) => (
            <li key={id} class="cast-item">
              <span class="cast-name">{name}</span>
              {principal ? <span class="cast-principal">Principal</span> : null}
              {actions ? (
                <span class="cast-actions">
                  {principal ? null : (
                    <button
                      type="button"
                      class="button button-quiet"
                      disabled={actions.disabled}
                      onClick={() => actions.onPrincipal(id, name)}
                    >
                      Hacer principal <span class="visually-hidden">a {name}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    class="button button-quiet"
                    disabled={actions.disabled}
                    onClick={() => actions.onUnassign(id, name)}
                  >
                    Quitar <span class="visually-hidden">a {name} de la plaza</span>
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {actions ? <CastAdder seat={seat} actions={actions} /> : null}
    </fieldset>
  );
}

function CastAdder({ seat, actions }: { readonly seat: Seat; readonly actions: CastActions }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const still = actions.options.some(({ characterId }) => characterId === chosen);
  if (actions.options.length === 0) return <p class="form-note">{NOTHING_TO_ADD}</p>;
  return (
    <div class="cast-add">
      <div class="field">
        <SearchCombobox
          label="Añadir personaje"
          hiddenLabel={`a la ${seatName(seat).toLowerCase()}`}
          items={actions.options}
          keyOf={({ characterId }) => characterId}
          textOf={({ name }) => name}
          describe={() => ({})}
          query={text}
          onQuery={(typed) => {
            setText(typed);
            setChosen(null);
          }}
          selectedKey={still ? chosen : null}
          disabled={actions.disabled}
          onPick={({ characterId }) => setChosen(characterId)}
        />
      </div>
      <button
        type="button"
        class="button"
        disabled={actions.disabled || !still}
        onClick={() => {
          setText('');
          setChosen(null);
          actions.onAssign(chosen as string);
        }}
      >
        Añadir <span class="visually-hidden">a la {seatName(seat).toLowerCase()}</span>
      </button>
    </div>
  );
}
