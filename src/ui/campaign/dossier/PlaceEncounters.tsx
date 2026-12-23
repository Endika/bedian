import { useEffect, useState } from 'preact/hooks';
import { counted } from '../../../application/shared/plural';
import type { Dossier, DossierEncounter } from '../../../domain/campaign/dossier/Dossier';
import { DOSSIER_SECTIONS } from '../../../domain/campaign/dossier/parseDossier';
import { NewSceneItem } from './NewSceneItem';

type Props = {
  placeId: string;
  /** What tells this list from another of the same place on the page: the scene and the place. */
  idKey: string;
  encounters: Dossier['encounters'];
  busy: boolean;
  /** Goes to the card of the encounter, where all of it is written. */
  onOpen(id: string): void;
  onCreate(title: string, notes: string): void;
};

const newEncounterId = (idKey: string): string => `dossier-scene-new-encounter-${idKey}`;

export const openEncounterId = (idKey: string, encounterId: string): string =>
  `dossier-scene-encounter-${idKey}-${encounterId}`;

function foesLine({ foeList, foes }: DossierEncounter): string {
  const total = foeList.reduce((sum, foe) => sum + foe.count, 0);
  if (total > 0) return counted(total, 'enemigo', 'enemigos');
  return foes.trim() || 'Sin enemigos';
}

/** The encounters that happen in a place of the scene, and a short way to make another one there. */
export function PlaceEncounters({ placeId, idKey, encounters, busy, onOpen, onCreate }: Props) {
  const [creating, setCreating] = useState(false);
  const [giveBack, setGiveBack] = useState(false);
  useEffect(() => {
    if (!giveBack) return;
    setGiveBack(false);
    document.getElementById(newEncounterId(idKey))?.focus();
  }, [giveBack, idKey]);
  const here = encounters.flatMap((encounter, index) =>
    encounter.placeId === placeId ? [{ encounter, index }] : [],
  );
  const { max, fields } = DOSSIER_SECTIONS.encounters;

  return (
    <fieldset class="dossier-links">
      <legend>Encuentros en este lugar</legend>
      {here.length === 0 ? (
        <p class="form-note">Aquí no hay ningún encuentro.</p>
      ) : (
        <ul class="dossier-encounters">
          {here.map(({ encounter, index }) => (
            <li key={encounter.id}>
              <button
                id={openEncounterId(idKey, encounter.id)}
                type="button"
                class="dossier-jump"
                onClick={() => onOpen(encounter.id)}
              >
                Encuentro {index + 1}: {encounter.title.trim() || 'sin título'}
              </button>
              <span class="form-note">{foesLine(encounter)}</span>
            </li>
          ))}
        </ul>
      )}
      {encounters.length >= max ? (
        <p class="form-note">El dosier ya tiene {max} encuentros: no caben más.</p>
      ) : creating ? (
        <NewSceneItem
          idKey={newEncounterId(idKey)}
          noun="encuentro"
          name={fields.title}
          detail={{ label: 'Notas', ...fields.notes }}
          onCancel={() => {
            setCreating(false);
            setGiveBack(true);
          }}
          onCreate={(title, notes) => {
            setCreating(false);
            onCreate(title, notes);
          }}
        />
      ) : (
        <div class="dossier-actions">
          <button
            id={newEncounterId(idKey)}
            type="button"
            class="button button-quiet"
            disabled={busy}
            aria-expanded="false"
            onClick={() => setCreating(true)}
          >
            Añadir encuentro aquí
          </button>
        </div>
      )}
    </fieldset>
  );
}
