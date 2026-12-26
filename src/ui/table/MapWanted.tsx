import { useRef, useState } from 'preact/hooks';
import { gmErrorMessage } from '../../application/ai/gmMessages';
import { addBlankMap } from '../../application/board/addBlankMap';
import type { MapSummary } from '../../application/board/MapRepository';
import { placeRequest } from '../../application/campaign/dossier/placeRequest';
import { MAP_WORKING_MESSAGE } from '../../application/campaign/dossier/writerMessages';
import {
  giveMapAndGo,
  lastMapRequest,
  type MapRequest,
  placeWithoutMap,
} from '../../application/campaign/play/mapWanted';
import { monstersOrNone, travel } from '../../application/campaign/play/travel';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import type { DossierPlace } from '../../domain/campaign/dossier/Dossier';
import type { GmMode } from '../../domain/campaign/tableSettings';
import { MapGenerationNotice } from '../campaign/dossier/MapGenerationNotice';
import { useMapGeneration } from '../campaign/dossier/useMapGeneration';
import { useMapShelf } from '../campaign/dossier/useMapShelf';
import { useLoad } from '../pages/compendium/useLoad';
import { SearchCombobox } from '../search/SearchCombobox';
import { useServices } from '../services/ServicesProvider';
import '../campaign/dossier/dossier.css';
import './quickStart.css';

const BASIC_COLUMNS = 20;
const BASIC_ROWS = 15;
const NAMELESS = 'Un lugar de la aventura';
const GOING_MESSAGE = 'Llevando al grupo…';
const ARRIVAL_LABEL = 'La llegada';
const TELLING_MESSAGE = 'El máster está contando la llegada…';

type Props = {
  campaignId: string;
  gmMode: GmMode | null;
  /** What has been told at the table. */
  events: readonly GameEvent[];
  /** The table was taken to this board. */
  onArrived(boardId: string): void;
};

/** What whoever runs the table reads when the story wants to go to a place that has no map: the ways to give it one and go. */
export function MapWanted({ events, ...rest }: Props) {
  const request = lastMapRequest(events);
  return request === null ? null : <Asked key={request.seq} request={request} {...rest} />;
}

function Asked({ request, ...rest }: Omit<Props, 'events'> & { request: MapRequest }) {
  const { dossiers, gm } = useServices();
  const library = useMapShelf();
  const { state } = useLoad(
    () => dossiers.load(rest.campaignId),
    [dossiers, rest.campaignId, request.placeId],
  );
  const [closed, setClosed] = useState(false);
  const [arrival, setArrival] = useState<'none' | 'telling' | { failed: string }>('none');
  const tell = async () => {
    setArrival('telling');
    const told = await gm.tellArrival(rest.campaignId, request.seq);
    if (told.ok || told.error === 'already_begun') setClosed(true);
    else setArrival({ failed: gmErrorMessage(told.error, told.scope) });
  };
  if (!closed && arrival !== 'none') {
    return (
      <section class="quick-start" aria-label={ARRIVAL_LABEL}>
        <p class={arrival === 'telling' ? 'form-note' : 'form-error'} role="status">
          {arrival === 'telling' ? TELLING_MESSAGE : arrival.failed}
        </p>
        {arrival === 'telling' ? null : (
          <div class="dossier-actions">
            <button type="button" class="button" onClick={() => void tell()}>
              Probar otra vez
            </button>
            <button type="button" class="button button-quiet" onClick={() => setClosed(true)}>
              Ahora no
            </button>
          </div>
        )}
      </section>
    );
  }
  if (closed || state.status !== 'ready' || !state.data.ok || !state.data.value) return null;
  const { dossier } = state.data.value;
  if (dossier === null || library.shelf.status !== 'ready') return null;
  const place = placeWithoutMap(dossier, request.placeId, library.shelf.maps);
  return place === null ? null : (
    <MapChoices
      {...rest}
      place={place}
      library={library}
      companionIds={request.companionIds}
      arriving
      note="La historia va hacia allí, pero ese lugar no tiene mapa. Elige uno y el grupo viajará."
      onArrived={(boardId) => {
        if (boardId !== null) rest.onArrived(boardId);
        if (rest.gmMode === 'ia') void tell();
        else setClosed(true);
      }}
      onClose={() => setClosed(true)}
    />
  );
}

type ChoicesProps = Pick<Props, 'campaignId' | 'gmMode'> & {
  place: DossierPlace;
  library: ReturnType<typeof useMapShelf>;
  note: string;
  /** The tokens of the people of the story who go with the party. */
  companionIds?: readonly string[];
  /** The party goes there from the place it is at now. */
  arriving?: boolean;
  /** The party is there; null when the table did not have to change its board. */
  onArrived(boardId: string | null): void;
  onClose(): void;
};

/** The ways to give a place its map and take the party there. */
export function MapChoices({
  campaignId,
  gmMode,
  place,
  library,
  note,
  companionIds = [],
  arriving = false,
  onArrived,
  onClose,
}: ChoicesProps) {
  const { board, dossiers, maps, compendium } = useServices();
  const [choosing, setChoosing] = useState(false);
  const [going, setGoing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const running = useRef(false);
  const name = place.name.trim() || NAMELESS;
  const { shelf } = library;
  const owned: readonly MapSummary[] = shelf.status === 'ready' ? shelf.maps : [];

  /** Runs one trip at a time; `mapOf` says the map to go to, or null when it has said why there is none. */
  const go = async (mapOf: () => Promise<string | null>) => {
    if (running.current) return;
    running.current = true;
    setGoing(true);
    setProblem(null);
    const mapId = await mapOf();
    const outcome =
      mapId === null
        ? null
        : await giveMapAndGo(
            {
              dossiers,
              travel: async (trip) =>
                travel({ board, dossiers }, campaignId, trip, {
                  gmMode,
                  monsters: await monstersOrNone(compendium),
                }),
            },
            campaignId,
            place.id,
            mapId,
            companionIds,
          );
    running.current = false;
    setGoing(false);
    if (outcome === null) return;
    if (!outcome.ok) {
      setProblem(outcome.message);
      return;
    }
    onArrived(outcome.boardId);
  };

  const generation = useMapGeneration(campaignId, shelf, {
    onMade: (_placeId, map) => {
      library.added(map);
      void go(async () => map.id);
    },
    onStray: library.added,
  });

  const basic = async (): Promise<string | null> => {
    const made = await addBlankMap(
      maps,
      shelf,
      crypto.randomUUID(),
      name,
      BASIC_COLUMNS,
      BASIC_ROWS,
    );
    if (!made.ok) {
      setProblem(made.message);
      return null;
    }
    library.added(made.map);
    return made.map.id;
  };

  const drawing = generation.working !== null;
  const busy = going || drawing || generation.unsaved;
  return (
    <section class="quick-start" aria-labelledby="map-wanted-title">
      <h2 id="map-wanted-title">Falta un mapa: {name}</h2>
      <p class="form-note">{note}</p>
      <div class="dossier-actions">
        <button
          type="button"
          class="button"
          disabled={busy}
          onClick={() => {
            setChoosing(false);
            setProblem(null);
            void generation.ask(place.id, placeRequest(place) ?? name, name, { arriving });
          }}
        >
          Generar con IA
        </button>
        {owned.length === 0 ? null : (
          <button
            type="button"
            class="button button-quiet"
            disabled={busy}
            aria-expanded={choosing}
            onClick={() => setChoosing(!choosing)}
          >
            Elegir de mis mapas
          </button>
        )}
        <button
          type="button"
          class="button button-quiet"
          disabled={busy}
          onClick={() => void go(basic)}
        >
          Mapa básico
        </button>
        <button type="button" class="button button-quiet" disabled={busy} onClick={onClose}>
          Ahora no
        </button>
      </div>
      {choosing ? (
        <SearchCombobox
          label="Buscar en tus mapas"
          items={owned}
          keyOf={(map) => map.id}
          textOf={(map) => map.name}
          describe={(map) => ({ detail: `${map.width} × ${map.height} casillas` })}
          disabled={busy}
          onPick={(map) => void go(async () => map.id)}
        />
      ) : null}
      <p class={problem ? 'form-error' : 'form-note'} role="status">
        {problem ?? (going ? GOING_MESSAGE : drawing ? MAP_WORKING_MESSAGE : '')}
      </p>
      <MapGenerationNotice
        working={drawing}
        seconds={generation.seconds}
        notice={generation.notice}
        unsaved={generation.unsaved}
        onCancel={generation.cancel}
        onRetry={() => void generation.retrySave()}
        onDiscard={generation.discard}
      />
    </section>
  );
}
