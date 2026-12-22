import { useEffect, useRef, useState } from 'preact/hooks';
import type { MapSummary } from '../../../application/board/MapRepository';
import type { Shelf } from '../../../application/campaign/dossier/placeMap';
import { placeMapState } from '../../../application/campaign/dossier/placeMap';
import {
  EMPTY_LIBRARY_MESSAGE,
  LOADING_MAPS_MESSAGE,
  MISSING_MAP_MESSAGE,
} from '../../../application/campaign/dossier/placeMapMessages';
import { mapEditorFromDossier } from '../../../application/navigation/dossierReturn';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';
import { focusField } from '../../auth/focusField';
import { MapThumbnail } from '../../maps/MapThumbnail';
import { SearchCombobox } from '../../search/SearchCombobox';

type Props = {
  campaignId: string;
  place: DossierPlace;
  /** What tells this map box from another of the same place on the page, in the ids of its buttons. */
  idKey: string;
  /** How the place is named in the labels of its buttons, such as "Lugar 1: El pozo". */
  name: string;
  shelf: Shelf;
  busy: boolean;
  /** The table is being taken to a place: no one else can be asked for until it ends. */
  going: boolean;
  /** This place is the one the AI is drawing. */
  drawing: boolean;
  /** The AI is drawing a map, for this place or another. */
  drawingAny: boolean;
  onGo(): void;
  onGenerate(): void;
  onRetry(): void;
  onPick(map: MapSummary): void;
  onUnlink(): void;
};

export const mapBoxId = (key: string): string => `dossier-map-${key}`;
export const mapButtonId = (action: string, key: string): string => `dossier-map-${action}-${key}`;

const CHOOSE_LABEL = {
  none: 'Elegir mapa',
  linked: 'Cambiar mapa',
  missing: 'Elegir otro',
} as const;

const size = ({ width, height }: MapSummary): string => `${width} × ${height} casillas`;

/** The map of a place: what it is, and what can be done with it. */
export function PlaceMap({
  campaignId,
  place,
  idKey,
  name,
  shelf,
  busy,
  going,
  drawing,
  drawingAny,
  onGo,
  onGenerate,
  onRetry,
  onPick,
  onUnlink,
}: Props) {
  const [choosing, setChoosing] = useState(false);
  const chooser = useRef<HTMLDivElement>(null);
  const ready = shelf.status === 'ready';
  const owned = ready ? shelf.maps : [];
  /** Null when the place has a map and the library has not said yet whether it is still there. */
  const state = ready
    ? placeMapState(place.mapId, owned)
    : place.mapId === null
      ? ({ kind: 'none' } as const)
      : null;
  const listing = choosing && ready;
  useEffect(() => {
    if (listing) (chooser.current as HTMLDivElement).querySelector('input')?.focus();
  }, [listing]);
  const chooseId = mapButtonId('choose', idKey);

  const generate = (
    <button
      id={mapButtonId('generate', idKey)}
      class="button button-quiet"
      type="button"
      aria-disabled={drawingAny ? 'true' : undefined}
      aria-label={`Generar mapa de ${name}`}
      onClick={onGenerate}
    >
      {drawing ? 'Dibujando…' : 'Generar mapa'}
    </button>
  );
  const choose = (label: string) => (
    <button
      id={chooseId}
      class="button button-quiet"
      type="button"
      aria-expanded={choosing}
      aria-label={`${label} para ${name}`}
      disabled={busy}
      onClick={() => setChoosing(!choosing)}
    >
      {label}
    </button>
  );
  const unlink = (
    <button
      id={mapButtonId('unlink', idKey)}
      class="button button-quiet"
      type="button"
      aria-label={`Quitar el mapa de ${name}`}
      disabled={busy}
      onClick={() => {
        setChoosing(false);
        onUnlink();
      }}
    >
      Quitar mapa
    </button>
  );

  return (
    <fieldset id={mapBoxId(idKey)} class="dossier-map" tabIndex={-1}>
      <legend class="dossier-map-title">Mapa</legend>
      {shelf.status === 'failed' ? (
        <div class="dossier-map-problem">
          <p class="form-error" role="alert">
            {shelf.message}
          </p>
          <button type="button" class="button button-quiet" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      ) : null}
      {shelf.status === 'loading' ? <p class="form-note">{LOADING_MAPS_MESSAGE}</p> : null}
      {state?.kind === 'linked' ? (
        <div class="dossier-map-linked">
          <MapThumbnail mapId={state.map.id} name={state.map.name} />
          <div class="dossier-map-info">
            <p class="dossier-map-name">{state.map.name}</p>
            <p class="form-note">{size(state.map)}</p>
          </div>
        </div>
      ) : null}
      {state?.kind === 'missing' ? (
        <p class="form-error dossier-map-missing">{MISSING_MAP_MESSAGE}</p>
      ) : null}
      {state?.kind === 'none' ? <p class="form-note">Este lugar aún no tiene mapa.</p> : null}
      <div class="dossier-actions">
        {state?.kind === 'linked' ? (
          <a
            id={mapButtonId('open', idKey)}
            class="button button-quiet"
            href={mapEditorFromDossier(state.map.id, campaignId, idKey)}
            aria-label={`Abrir en el editor el mapa de ${name}`}
          >
            Abrir en el editor
          </a>
        ) : null}
        {state?.kind === 'linked' ? (
          <button
            id={mapButtonId('go', idKey)}
            class="button"
            type="button"
            disabled={busy || going}
            aria-label={`Ir a este lugar: ${name}`}
            onClick={onGo}
          >
            {going ? 'Yendo…' : 'Ir a este lugar'}
          </button>
        ) : null}
        {state === null || state.kind === 'linked' ? null : generate}
        {ready && state ? choose(CHOOSE_LABEL[state.kind]) : null}
        {place.mapId !== null ? unlink : null}
      </div>
      {listing ? (
        <div class="dossier-map-chooser" ref={chooser}>
          {owned.length === 0 ? (
            <p class="form-note">{EMPTY_LIBRARY_MESSAGE}</p>
          ) : (
            <SearchCombobox
              label="Buscar en tus mapas"
              items={owned}
              keyOf={(map) => map.id}
              textOf={(map) => map.name}
              describe={(map) => ({ detail: size(map) })}
              selectedKey={place.mapId}
              disabled={busy}
              onPick={(map) => {
                setChoosing(false);
                onPick(map);
              }}
            />
          )}
          <button
            type="button"
            class="button button-quiet"
            onClick={() => {
              setChoosing(false);
              focusField(chooseId);
            }}
          >
            Cancelar
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}
