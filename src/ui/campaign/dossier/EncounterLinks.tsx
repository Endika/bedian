import type { DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import type { Desk } from './desk';
import { type Bestiary, FoePicker, PlaceSelect } from './LinkFields';

const NO_PLACE_WARNING = 'Este encuentro no tiene lugar. Elige uno de la lista de más arriba.';

type Props = {
  desk: Desk;
  encounter: DossierEncounter;
  lacksPlace: boolean;
  bestiary: Bestiary;
};

/** Where an encounter happens and who is fought in it. */
export function EncounterLinks({ desk, encounter, lacksPlace, bestiary }: Props) {
  const { draft, busy, change, announce } = desk;
  return (
    <>
      <PlaceSelect encounter={encounter} places={draft.places} busy={busy} dispatch={change} />
      {lacksPlace ? (
        <p class="dossier-warning">
          <span aria-hidden="true">▲</span> {NO_PLACE_WARNING}
        </p>
      ) : null}
      <FoePicker
        encounter={encounter}
        bestiary={bestiary}
        busy={busy}
        dispatch={change}
        announce={announce}
      />
    </>
  );
}
