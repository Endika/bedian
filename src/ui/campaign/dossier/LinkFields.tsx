import { useState } from 'preact/hooks';
import type { EditorAction } from '../../../application/campaign/dossier/dossierEditor';
import { monsterResultsText } from '../../../application/campaign/dossier/linkMessages';
import type { Listing, MonsterEntry } from '../../../application/compendium/listings';
import { LOAD_ERROR } from '../../../application/compendium/messages';
import { rankMatches } from '../../../application/search/rankMatches';
import type {
  DossierEncounter,
  DossierPlace,
  DossierScene,
} from '../../../domain/campaign/dossier/Dossier';
import { MAX_FOE_COUNT, MAX_LINKED } from '../../../domain/campaign/dossier/parseDossier';
import { Combobox } from './Combobox';
import { fieldId } from './sections';

export type Bestiary =
  | { status: 'loading' }
  | { status: 'failed'; retry(): void }
  | { status: 'ready'; monsters: Listing<MonsterEntry>['entries'] };

type Shared = {
  busy: boolean;
  dispatch(action: EditorAction): void;
  announce(text: string): void;
};

const placeLabel = (place: DossierPlace, index: number): string =>
  place.name.trim() || `Lugar ${index + 1}`;

export function PlaceSelect({
  encounter,
  places,
  busy,
  dispatch,
}: Pick<Shared, 'busy' | 'dispatch'> & {
  encounter: DossierEncounter;
  places: readonly DossierPlace[];
}) {
  const id = fieldId('place', encounter.id);
  const hintId = `${id}-hint`;
  const current = places.find((place) => place.id === encounter.placeId)?.id ?? '';
  return (
    <div class="field">
      <label for={id}>Lugar</label>
      <small id={hintId} class="dossier-hint">
        {places.length === 0
          ? 'Añade lugares en la sección Lugares para poder elegir uno.'
          : 'Uno de los lugares de este dosier.'}
      </small>
      <select
        id={id}
        value={current}
        disabled={busy}
        aria-describedby={hintId}
        onChange={(event) =>
          dispatch({
            type: 'set-place',
            id: encounter.id,
            placeId: event.currentTarget.value || null,
          })
        }
      >
        <option value="">Sin lugar</option>
        {places.map((place, index) => (
          <option key={place.id} value={place.id}>
            {placeLabel(place, index)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Search({
  encounter,
  bestiary,
  busy,
  dispatch,
  announce,
}: Shared & { encounter: DossierEncounter; bestiary: Bestiary }) {
  const [query, setQuery] = useState('');
  const id = fieldId('foe-search', encounter.id);
  if (bestiary.status === 'failed') {
    return (
      <div class="map-notice" role="alert">
        <p>{LOAD_ERROR}</p>
        <button type="button" class="tool" onClick={bestiary.retry}>
          Reintentar
        </button>
      </div>
    );
  }
  if (bestiary.status === 'loading') {
    return <p class="form-note">Abriendo el bestiario…</p>;
  }
  const { shown, total } = rankMatches(bestiary.monsters, query, (monster) => monster.name);
  const pick = (monster: { id: string; label: string }) => {
    const known = encounter.foeList.find((foe) => foe.monsterId === monster.id);
    if (!known && encounter.foeList.length >= MAX_LINKED) {
      announce(`Ya hay ${MAX_LINKED} tipos de enemigo: quita alguno para añadir otro.`);
      return;
    }
    if (known && known.count >= MAX_FOE_COUNT) {
      announce(`${monster.label} ya está al máximo: ${MAX_FOE_COUNT}.`);
      return;
    }
    dispatch({ type: 'add-foe', id: encounter.id, monsterId: monster.id });
    announce(
      known
        ? `${monster.label}: ahora ${known.count + 1}.`
        : `Se ha añadido ${monster.label} a los enemigos.`,
    );
  };
  return (
    <Combobox
      id={id}
      label="Buscar enemigo del bestiario"
      query={query}
      options={shown.map((monster) => ({
        id: monster.id,
        label: monster.name,
        detail: monster.summary,
      }))}
      summary={monsterResultsText(shown.length, total)}
      disabled={busy}
      onQuery={setQuery}
      onPick={pick}
    />
  );
}

export function FoePicker({
  encounter,
  bestiary,
  busy,
  dispatch,
  announce,
}: Shared & { encounter: DossierEncounter; bestiary: Bestiary }) {
  const names = new Map(
    bestiary.status === 'ready' ? bestiary.monsters.map((m) => [m.id, m.name]) : [],
  );
  return (
    <fieldset class="dossier-links">
      <legend>Enemigos</legend>
      <Search
        encounter={encounter}
        bestiary={bestiary}
        busy={busy}
        dispatch={dispatch}
        announce={announce}
      />
      {bestiary.status === 'loading' ? null : encounter.foeList.length === 0 ? (
        <p class="form-note">Aún no hay enemigos elegidos del bestiario.</p>
      ) : (
        <ul class="dossier-foes">
          {encounter.foeList.map((foe) => {
            const name = names.get(foe.monsterId) ?? foe.monsterId;
            const set = (count: number) => {
              if (busy) return;
              dispatch({
                type: 'set-foe-count',
                id: encounter.id,
                monsterId: foe.monsterId,
                count,
              });
              announce(`${name}: ${count}.`);
            };
            return (
              <li key={foe.monsterId} class="dossier-foe">
                <span class="dossier-foe-name">{name}</span>
                <span class="dossier-foe-count">
                  <button
                    type="button"
                    class="tool"
                    aria-label={`Quitar uno: ${name}`}
                    aria-disabled={busy || foe.count <= 1 ? 'true' : undefined}
                    onClick={() => foe.count > 1 && set(foe.count - 1)}
                  >
                    −
                  </button>
                  <span class="dossier-foe-value">{foe.count}</span>
                  <button
                    type="button"
                    class="tool"
                    aria-label={`Añadir uno: ${name}`}
                    aria-disabled={busy || foe.count >= MAX_FOE_COUNT ? 'true' : undefined}
                    onClick={() => foe.count < MAX_FOE_COUNT && set(foe.count + 1)}
                  >
                    +
                  </button>
                </span>
                <button
                  type="button"
                  class="button button-quiet"
                  aria-label={`Quitar ${name} de los enemigos`}
                  aria-disabled={busy ? 'true' : undefined}
                  onClick={() => {
                    if (busy) return;
                    dispatch({ type: 'remove-foe', id: encounter.id, monsterId: foe.monsterId });
                    announce(`Se ha quitado ${name} de los enemigos.`);
                  }}
                >
                  Quitar
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p class="form-note">
        Hasta {MAX_LINKED} tipos de enemigo, de 1 a {MAX_FOE_COUNT} de cada uno.
      </p>
    </fieldset>
  );
}

export function ScenePlaces({
  scene,
  places,
  busy,
  dispatch,
}: Pick<Shared, 'busy' | 'dispatch'> & {
  scene: DossierScene;
  places: readonly DossierPlace[];
}) {
  const full = scene.placeIds.length >= MAX_LINKED;
  return (
    <fieldset class="dossier-links">
      <legend>Lugares</legend>
      {places.length === 0 ? (
        <p class="form-note">Aún no hay lugares: añádelos en la sección Lugares.</p>
      ) : (
        <ul class="dossier-checks">
          {places.map((place, index) => {
            const checked = scene.placeIds.includes(place.id);
            return (
              <li key={place.id}>
                <label class="check-inline">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy || (full && !checked)}
                    onChange={() =>
                      dispatch({ type: 'toggle-scene-place', id: scene.id, placeId: place.id })
                    }
                  />
                  {placeLabel(place, index)}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p class="form-note">Hasta {MAX_LINKED} lugares por escena.</p>
    </fieldset>
  );
}
