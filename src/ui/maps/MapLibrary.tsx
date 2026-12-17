import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { createDraftStore } from '../../application/board/editor/draftStore';
import {
  type ActionResult,
  createMap,
  duplicateMap,
  renameMap,
} from '../../application/board/editor/libraryActions';
import { isSideText } from '../../application/board/editor/sideRange';
import {
  MAP_LIMIT,
  MAP_NAME_MAX_LENGTH,
  type MapListing,
  mapTotal,
} from '../../application/board/MapRepository';
import { isMapName } from '../../application/board/mapCodec';
import {
  MAP_NAME_MESSAGE,
  MAP_SIZE_MESSAGE,
  mapErrorMessage,
} from '../../application/board/messages';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { Field } from '../auth/Field';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { CarryToTable } from './CarryToTable';
import { ConfirmBar } from './ConfirmBar';
import { MapsGate } from './MapsGate';
import { MapThumbnail } from './MapThumbnail';
import './maps.css';

type Row =
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'carry'; id: string }
  | null;
type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; listing: MapListing };

const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('es-ES');

function Library({ userId }: { userId: string }) {
  const { maps } = useServices();
  const { route } = useLocation();
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const [name, setName] = useState('');
  const [columns, setColumns] = useState('20');
  const [rows, setRows] = useState('15');
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [sizeError, setSizeError] = useState<string | undefined>(undefined);
  const [row, setRow] = useState<Row>(null);
  const [rowName, setRowName] = useState('');
  const [rowError, setRowError] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    maps.list().then((result) => {
      if (!current) return;
      setLoad(
        result.ok
          ? { status: 'ready', listing: result.value }
          : { status: 'failed', message: mapErrorMessage(result.error) },
      );
    });
    return () => {
      current = false;
    };
  }, [maps, version]);

  const refresh = () => setVersion((count) => count + 1);

  const run = async (action: () => Promise<ActionResult>, after?: () => void) => {
    setProblem(null);
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      after?.();
      refresh();
    } else {
      setProblem(mapErrorMessage(result.error));
    }
  };

  if (load.status === 'loading') return <PageHeader title="Tus mapas" />;
  if (load.status === 'failed') {
    return (
      <div>
        <PageHeader title="Tus mapas" />
        <p class="panel" role="alert">
          {load.message}
        </p>
        <button type="button" class="tool" onClick={refresh}>
          Reintentar
        </button>
      </div>
    );
  }

  const { listing } = load;
  const total = mapTotal(listing);
  const full = total >= MAP_LIMIT;

  const create = (event: Event) => {
    event.preventDefault();
    if (full || busy) return;
    const trimmed = name.trim();
    const nameProblem = isMapName(trimmed) ? undefined : MAP_NAME_MESSAGE;
    const sizeProblem = isSideText(columns) && isSideText(rows) ? undefined : MAP_SIZE_MESSAGE;
    setNameError(nameProblem);
    setSizeError(sizeProblem);
    if (nameProblem || sizeProblem) return;
    const id = crypto.randomUUID();
    run(
      () => createMap(maps, id, trimmed, Number(columns), Number(rows)),
      () => route(withBase(`/mapas/${id}`)),
    );
  };

  const startRename = (id: string, current: string) => {
    setRow({ kind: 'rename', id });
    setRowName(current);
    setRowError(undefined);
  };

  const rename = (event: Event) => {
    event.preventDefault();
    const trimmed = rowName.trim();
    if (!isMapName(trimmed)) {
      setRowError(MAP_NAME_MESSAGE);
      return;
    }
    const id = (row as { id: string }).id;
    run(
      () => renameMap(maps, drafts, id, trimmed),
      () => setRow(null),
    );
  };

  const remove = (id: string) =>
    run(
      () => maps.delete(id).then((result) => (result.ok ? { ok: true } : result)),
      () => {
        drafts.clear(id);
        setRow(null);
      },
    );

  return (
    <div class="map-library">
      <PageHeader
        title="Tus mapas"
        lead="Dibuja los planos de tus aventuras: muros, puertas, ventanas y terreno."
      />

      <p class="map-count" role="status">
        {total} de {MAP_LIMIT} mapas
      </p>
      {problem ? (
        <p class="form-error" role="alert">
          {problem}
        </p>
      ) : null}

      <form class="panel map-create" onSubmit={create} noValidate>
        <h2>Nuevo mapa</h2>
        <Field
          id="map-name"
          label="Nombre"
          type="text"
          value={name}
          autocomplete="off"
          maxLength={MAP_NAME_MAX_LENGTH}
          error={nameError}
          onInput={setName}
        />
        <div class="map-create-size">
          <Field
            id="map-columns"
            label="Ancho (casillas)"
            type="text"
            value={columns}
            autocomplete="off"
            error={sizeError}
            onInput={setColumns}
          />
          <Field
            id="map-rows"
            label="Alto (casillas)"
            type="text"
            value={rows}
            autocomplete="off"
            error={undefined}
            onInput={setRows}
          />
        </div>
        {full ? <p class="form-error">{mapErrorMessage('too_many')}</p> : null}
        <button
          type="submit"
          class="tool tool-primary"
          aria-disabled={full || busy ? 'true' : undefined}
        >
          Crear mapa
        </button>
      </form>

      {total === 0 ? (
        <p class="panel" role="status">
          Tu mapoteca está vacía: crea el primer plano y empieza a trazar muros.
        </p>
      ) : (
        <ul class="map-list">
          {listing.maps.map((map) => (
            <li key={map.id} class="panel map-item">
              {row?.kind === 'rename' && row.id === map.id ? (
                <form class="map-rename" onSubmit={rename} noValidate>
                  <Field
                    id={`rename-${map.id}`}
                    label={`Nuevo nombre de ${map.name}`}
                    type="text"
                    value={rowName}
                    autocomplete="off"
                    maxLength={MAP_NAME_MAX_LENGTH}
                    error={rowError}
                    onInput={setRowName}
                  />
                  <button type="submit" class="tool tool-primary" disabled={busy}>
                    Guardar nombre
                  </button>
                  <button type="button" class="tool" onClick={() => setRow(null)}>
                    Cancelar
                  </button>
                </form>
              ) : (
                <>
                  <a class="map-item-thumb" href={withBase(`/mapas/${map.id}`)} tabIndex={-1}>
                    <MapThumbnail mapId={map.id} name={map.name} />
                  </a>
                  <div class="map-item-head">
                    <h2>
                      <a href={withBase(`/mapas/${map.id}`)}>{map.name}</a>
                    </h2>
                    <p class="map-meta">
                      {map.width} × {map.height} casillas · {formatDate(map.updatedAt)}
                    </p>
                  </div>
                  <div class="map-actions">
                    <button
                      type="button"
                      class="tool"
                      id={`carry-open-${map.id}`}
                      aria-label={`Llevar ${map.name} a la mesa`}
                      aria-expanded={row?.kind === 'carry' && row.id === map.id}
                      onClick={() => setRow({ kind: 'carry', id: map.id })}
                    >
                      Llevar a la mesa
                    </button>
                    <button
                      type="button"
                      class="tool"
                      aria-label={`Renombrar ${map.name}`}
                      onClick={() => startRename(map.id, map.name)}
                    >
                      Renombrar
                    </button>
                    <button
                      type="button"
                      class="tool"
                      aria-label={`Duplicar ${map.name}`}
                      aria-disabled={full || busy ? 'true' : undefined}
                      onClick={() =>
                        !full && !busy && run(() => duplicateMap(maps, map.id, crypto.randomUUID()))
                      }
                    >
                      Duplicar
                    </button>
                    <button
                      type="button"
                      class="tool"
                      aria-label={`Borrar ${map.name}`}
                      onClick={() => setRow({ kind: 'delete', id: map.id })}
                    >
                      Borrar
                    </button>
                  </div>
                </>
              )}
              {row?.kind === 'carry' && row.id === map.id ? (
                <CarryToTable
                  mapId={map.id}
                  mapName={map.name}
                  openerId={`carry-open-${map.id}`}
                  onClose={() => setRow(null)}
                />
              ) : null}
              {row?.kind === 'delete' && row.id === map.id ? (
                <ConfirmBar
                  question={`¿Borrar «${map.name}»? No hay vuelta atrás: el plano se pierde para siempre.`}
                  confirmLabel="Sí, borrar"
                  onConfirm={() => remove(map.id)}
                  onCancel={() => setRow(null)}
                />
              ) : null}
            </li>
          ))}
          {listing.unreadableIds.map((id) => (
            <li key={id} class="panel map-item">
              <div class="map-item-head">
                <h2>Plano ilegible</h2>
                <p class="map-meta">Este plano no se puede abrir; puedes borrarlo.</p>
              </div>
              <div class="map-actions">
                <button
                  type="button"
                  class="tool"
                  aria-label={`Borrar el plano ilegible ${id}`}
                  onClick={() => setRow({ kind: 'delete', id })}
                >
                  Borrar
                </button>
              </div>
              {row?.kind === 'delete' && row.id === id ? (
                <ConfirmBar
                  question="¿Borrar este plano ilegible? No hay vuelta atrás."
                  confirmLabel="Sí, borrar"
                  onConfirm={() => remove(id)}
                  onCancel={() => setRow(null)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MapLibrary() {
  return <MapsGate title="Tus mapas">{(userId) => <Library userId={userId} />}</MapsGate>;
}
