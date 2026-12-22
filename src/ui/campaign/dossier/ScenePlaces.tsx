import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { DossierPlace, DossierScene } from '../../../domain/campaign/dossier/Dossier';
import { DOSSIER_SECTIONS, MAX_LINKED } from '../../../domain/campaign/dossier/parseDossier';
import { placeLabel } from './LinkFields';
import { NewSceneItem } from './NewSceneItem';

const NO_PLACE_WARNING =
  'Esta escena no tiene lugar. Elige uno que ya exista o crea uno aquí mismo.';

export const pickId = (sceneId: string): string => `dossier-scene-pick-${sceneId}`;
const newPlaceId = (sceneId: string): string => `dossier-scene-new-${sceneId}`;

type Props = {
  scene: DossierScene;
  places: readonly DossierPlace[];
  busy: boolean;
  /** The place to show open from the start, when there are several. */
  shown: string | null;
  /** The editor of a place, as it stands inside this scene. */
  renderPlace(place: DossierPlace, index: number): ComponentChildren;
  onPick(place: DossierPlace): void;
  /** Adds the place to the dossier and to the scene, and gives back its id. */
  onCreate(name: string, description: string): string;
  onUnlink(place: DossierPlace): void;
};

/** Where a scene happens: its places with their own editors, one to pick among the others, and a way to make a new one. */
export function ScenePlaces({
  scene,
  places,
  busy,
  shown,
  renderPlace,
  onPick,
  onCreate,
  onUnlink,
}: Props) {
  const [choice, setChoice] = useState('');
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(shown);
  const [giveBack, setGiveBack] = useState(false);
  const linked = scene.placeIds.flatMap((id) => {
    const index = places.findIndex((place) => place.id === id);
    return index < 0 ? [] : [{ place: places[index]!, index }];
  });
  const spare = places.filter((place) => !scene.placeIds.includes(place.id));
  const sceneFull = scene.placeIds.length >= MAX_LINKED;
  const dossierFull = places.length >= DOSSIER_SECTIONS.places.max;
  const several = linked.length > 1;
  const pick = places.find((place) => place.id === choice);
  useEffect(() => {
    if (!giveBack) return;
    setGiveBack(false);
    document.getElementById(newPlaceId(scene.id))?.focus();
  }, [giveBack, scene.id]);

  const one = ({ place, index }: (typeof linked)[number]) => {
    const label = placeLabel(place, index);
    const unlink = (
      <div class="dossier-actions">
        <button
          type="button"
          class="button button-quiet"
          disabled={busy}
          aria-label={`Quitar ${label} de la escena`}
          onClick={() => onUnlink(place)}
        >
          Quitar de la escena
        </button>
      </div>
    );
    return several ? (
      <details key={place.id} class="dossier-scene-place" open={fresh === place.id}>
        <summary>{label}</summary>
        {renderPlace(place, index)}
        {unlink}
      </details>
    ) : (
      <fieldset key={place.id} class="dossier-scene-place">
        <legend class="visually-hidden">Lugar de la escena: {label}</legend>
        {renderPlace(place, index)}
        {unlink}
      </fieldset>
    );
  };

  return (
    <fieldset class="dossier-links dossier-where">
      <legend>Dónde ocurre</legend>
      <p class="form-note">
        {scene.placeIds.length} de {MAX_LINKED} lugares. Lo que cambies en un lugar vale para todo
        el dosier.
      </p>
      {linked.length === 0 ? (
        <p class="dossier-warning">
          <span aria-hidden="true">▲</span> {NO_PLACE_WARNING}
        </p>
      ) : null}
      {linked.map(one)}
      {spare.length > 0 ? (
        <div class="field">
          <label for={pickId(scene.id)}>Elegir un lugar</label>
          <div class="dossier-pick">
            <select
              id={pickId(scene.id)}
              value={choice}
              disabled={busy || sceneFull}
              onChange={(event) => setChoice(event.currentTarget.value)}
            >
              <option value="">Un lugar que ya existe…</option>
              {spare.map((place) => (
                <option key={place.id} value={place.id}>
                  {placeLabel(place, places.indexOf(place))}
                </option>
              ))}
            </select>
            <button
              type="button"
              class="button button-quiet"
              aria-disabled={busy || sceneFull || !pick ? 'true' : undefined}
              onClick={() => {
                if (busy || sceneFull || !pick) return;
                setChoice('');
                setFresh(pick.id);
                onPick(pick);
              }}
            >
              Añadir a la escena
            </button>
          </div>
        </div>
      ) : null}
      {sceneFull ? (
        <p class="form-note">
          Esta escena ya tiene {MAX_LINKED} lugares: quita alguno para añadir otro.
        </p>
      ) : dossierFull ? (
        <p class="form-note">
          El dosier ya tiene {DOSSIER_SECTIONS.places.max} lugares: no caben más.
        </p>
      ) : creating ? (
        <NewSceneItem
          idKey={`dossier-scene-new-place-${scene.id}`}
          noun="lugar"
          name={DOSSIER_SECTIONS.places.fields.name}
          detail={{ label: 'Descripción', ...DOSSIER_SECTIONS.places.fields.description }}
          onCancel={() => {
            setCreating(false);
            setGiveBack(true);
          }}
          onCreate={(name, description) => {
            setCreating(false);
            setFresh(onCreate(name, description));
          }}
        />
      ) : (
        <div class="dossier-actions">
          <button
            id={newPlaceId(scene.id)}
            type="button"
            class="button button-quiet"
            disabled={busy}
            aria-expanded="false"
            onClick={() => setCreating(true)}
          >
            Crear lugar nuevo
          </button>
        </div>
      )}
    </fieldset>
  );
}
