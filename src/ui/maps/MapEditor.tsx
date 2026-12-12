import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { describeMap } from '../../application/board/editor/describeMap';
import {
  createDraftStore,
  type MapDraftRecord,
  overwriteMap,
  type SaveOutcome,
  saveMap,
} from '../../application/board/editor/draftStore';
import { resizeMap, toggleFog } from '../../application/board/editor/EditorCommand';
import {
  canRedo,
  canUndo,
  commit,
  redo,
  startHistory,
  undo,
} from '../../application/board/editor/EditorHistory';
import { pressKey, shortcutOf } from '../../application/board/editor/keyboard';
import { type EditorStart, loadEditor } from '../../application/board/editor/loadEditor';
import {
  cellsAlong,
  dominantAxis,
  edgesAlong,
  type Layout,
  type Point,
  snapToEdge,
  snapTolerance,
} from '../../application/board/editor/snapToEdge';
import {
  DEFAULT_SETTINGS,
  isEdgeTool,
  paintEdgeWith,
  paintTerrainWith,
  type ToolSettings,
} from '../../application/board/editor/tools';
import { isMapId } from '../../application/board/mapCodec';
import { browserStorage } from '../../application/shared/storage';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { GridMap } from '../../domain/board/GridMap';
import { PageHeader } from '../layout/PageHeader';
import { NotFound } from '../pages/NotFound';
import { useServices } from '../services/ServicesProvider';
import { ConfirmBar } from './ConfirmBar';
import { CANVAS_MARGIN, MapCanvas } from './MapCanvas';
import { MapsGate } from './MapsGate';
import { OrphanBar } from './OrphanBar';
import { FogSwitch } from './tools/FogSwitch';
import { HistoryBar } from './tools/HistoryBar';
import { SizeForm } from './tools/SizeForm';
import { ToolPalette } from './tools/ToolPalette';
import './maps.css';

const ZOOM_STEPS = [12, 16, 24, 32, 40, 56, 72] as const;
const DEFAULT_ZOOM = 3;
/** How far, in cells, a stroke must go before its direction is read. */
const AXIS_LOCK_CELLS = 0.5;

const DRAFT_LOST_MESSAGE =
  'Este navegador no deja guardar el borrador: guarda el mapa antes de cerrar la pestaña o se perderán los cambios.';
const STALE_MESSAGE =
  'Este borrador parte de una versión anterior del mapa, que ha cambiado en otro sitio. Al guardar podrás elegir entre tu versión y la guardada.';

type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string; orphan: MapDraftRecord | null }
  | { status: 'ready'; start: EditorStart };

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);

/** The stroke under the pointer, as painted over the map it started from, and the axis it settled on once its direction was clear. */
type Stroke = {
  base: GridMap;
  map: GridMap;
  origin: Point;
  last: Point;
  axis: EdgeAddress['axis'] | null;
};

type Props = {
  id: string;
  start: EditorStart;
  userId: string;
  onDiscard(): void;
};

function Workbench({ id, start, userId, onDiscard }: Props) {
  const { maps } = useServices();
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [history, setHistory] = useState(() => startHistory(start.map));
  const [saved, setSaved] = useState<GridMap | null>(start.saved);
  const [base, setBase] = useState(start.baseUpdatedAt);
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_SETTINGS);
  const [cursor, setCursor] = useState<Cell>({ x: 0, y: 0 });
  const [cursorShown, setCursorShown] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [stroke, setStroke] = useState<GridMap | null>(null);
  const [heard, setHeard] = useState({ text: '', count: 0 });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [orphaned, setOrphaned] = useState(false);
  const [draftKept, setDraftKept] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const live = useRef<Stroke | null>(null);
  const page = useRef<HTMLDivElement>(null);

  const present = history.present;
  const shown = stroke ?? present;
  const cellPx = ZOOM_STEPS[zoom] as number;
  const dirty = present !== saved;
  const layout: Layout = { width: shown.width, height: shown.height, cellPx };

  const say = (text: string) => setHeard((now) => ({ text, count: now.count + 1 }));

  useEffect(() => {
    if (present === saved) {
      drafts.clear(id);
      setDraftKept(true);
    } else {
      setDraftKept(drafts.save(id, { name: start.name, map: present, baseUpdatedAt: base }));
    }
  }, [present, saved, base, drafts, id, start.name]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    const frame = (page.current as HTMLElement).querySelector('.map-frame') as HTMLElement;
    const room = frame.clientWidth - 2 * CANVAS_MARGIN;
    if (room <= 0) return;
    const fit = ZOOM_STEPS.filter((step) => step * present.width <= room).length - 1;
    setZoom(Math.max(fit, 0));
  }, []);

  const apply = (map: GridMap) => setHistory((current) => commit(current, map));

  const cancelStroke = () => {
    live.current = null;
    setStroke(null);
  };
  const doUndo = () => {
    cancelStroke();
    setHistory(undo);
  };
  const doRedo = () => {
    cancelStroke();
    setHistory(redo);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const shortcut = shortcutOf({
        key: event.key,
        shift: event.shiftKey,
        ctrl: event.ctrlKey || event.metaKey,
      });
      if (!shortcut || isTyping(event.target)) return;
      event.preventDefault();
      live.current = null;
      setStroke(null);
      setHistory(shortcut === 'undo' ? undo : redo);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const paintRun = (map: GridMap, from: Point, to: Point, axis: EdgeAddress['axis']): GridMap =>
    edgesAlong(from, to, layout, snapTolerance(cellPx), axis).reduce(
      (current, edge) => paintEdgeWith(current, settings, edge),
      map,
    );

  const strokeStart = (point: Point) => {
    let map = present;
    if (isEdgeTool(settings.tool)) {
      const edge = snapToEdge(point, layout, snapTolerance(cellPx));
      if (edge) map = paintEdgeWith(map, settings, edge);
    } else {
      map = cellsAlong(point, point, layout).reduce(
        (current, cell) => paintTerrainWith(current, settings, cell),
        map,
      );
    }
    live.current = { base: present, map, origin: point, last: point, axis: null };
    setStroke(map);
  };

  const strokeMove = (point: Point) => {
    const current = live.current;
    if (!current) return;
    if (isEdgeTool(settings.tool)) {
      if (current.axis === null) {
        const far = Math.hypot(point.x - current.origin.x, point.y - current.origin.y);
        const axis = far < cellPx * AXIS_LOCK_CELLS ? null : dominantAxis(current.origin, point);
        if (axis === null) {
          current.last = point;
          return;
        }
        current.axis = axis;
        current.map = paintRun(current.base, current.origin, point, axis);
      } else {
        current.map = paintRun(current.map, current.last, point, current.axis);
      }
    } else {
      current.map = cellsAlong(current.last, point, layout).reduce(
        (map, cell) => paintTerrainWith(map, settings, cell),
        current.map,
      );
    }
    current.last = point;
    setStroke(current.map);
  };

  const strokeEnd = () => {
    const current = live.current;
    live.current = null;
    setStroke(null);
    if (current) apply(current.map);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const outcome = pressKey(
      { map: present, cursor, settings },
      { key: event.key, shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey },
    );
    if (!outcome.handled) return;
    event.preventDefault();
    setCursor(outcome.cursor);
    setCursorShown(true);
    setSettings(outcome.settings);
    if (outcome.map !== present) apply(outcome.map);
    say(outcome.message);
  };

  const finish = (outcome: SaveOutcome, target: GridMap) => {
    if (outcome.ok) {
      setBase(outcome.updatedAt);
      setSaved(target);
      say('Mapa guardado.');
    } else if (outcome.error === 'conflict') {
      setConflict(true);
    } else if (outcome.error === 'not_found') {
      setOrphaned(true);
    } else {
      setProblem(outcome.message);
    }
  };

  const save = async () => {
    if (!dirty || saving) return;
    const target = present;
    setProblem(null);
    setConflict(false);
    setSaving(true);
    const outcome = await saveMap(maps, id, { name: start.name, map: target, baseUpdatedAt: base });
    setSaving(false);
    finish(outcome, target);
  };

  const overwrite = async () => {
    setConflict(false);
    setSaving(true);
    const outcome = await overwriteMap(maps, id, {
      name: start.name,
      map: present,
      baseUpdatedAt: base,
    });
    setSaving(false);
    if (outcome.ok) keepStored();
    else finish(outcome, present);
  };

  const keepStored = () => {
    drafts.clear(id);
    onDiscard();
  };

  const summaryId = 'map-summary';
  const summary = describeMap(shown);
  const visibleCursor =
    cursorShown && cursor.x < shown.width && cursor.y < shown.height ? cursor : null;

  return (
    <div class="map-editor" ref={page}>
      <header class="map-editor-head">
        <PageHeader title={start.name} />
        <div class="map-editor-save">
          <p class="map-state" role="status">
            {dirty ? 'Cambios sin guardar' : 'Todo guardado'}
          </p>
          <button
            type="button"
            class="tool tool-primary tool-big"
            aria-disabled={!dirty || saving ? 'true' : undefined}
            onClick={save}
          >
            Guardar
          </button>
          {dirty && saved !== null ? (
            <button type="button" class="tool" onClick={() => setConfirmDiscard(true)}>
              Descartar cambios
            </button>
          ) : null}
        </div>
      </header>

      {start.stale ? <p class="form-note">{STALE_MESSAGE}</p> : null}
      {dirty && !draftKept ? (
        <p class="form-error" role="alert">
          {DRAFT_LOST_MESSAGE}
        </p>
      ) : null}

      {confirmDiscard ? (
        <ConfirmBar
          question="¿Descartar los cambios sin guardar? Se vuelve al último plano guardado."
          confirmLabel="Sí, descartar"
          onConfirm={keepStored}
          onCancel={() => setConfirmDiscard(false)}
        />
      ) : null}

      {conflict ? (
        <ConfirmBar
          question="El mapa ha cambiado en otro sitio mientras lo editabas. ¿Qué versión se queda?"
          confirmLabel="Sobrescribir con mi versión"
          cancelLabel="Quedarme con la guardada"
          onConfirm={overwrite}
          onCancel={keepStored}
        />
      ) : null}

      {orphaned ? (
        <OrphanBar
          id={id}
          drafts={drafts}
          draft={{ name: start.name, map: present, baseUpdatedAt: base }}
        />
      ) : null}

      {problem ? (
        <p class="form-error" role="alert">
          {problem}
        </p>
      ) : null}

      <ToolPalette settings={settings} onChange={setSettings} />

      <div class="map-bar">
        <HistoryBar
          canUndo={canUndo(history)}
          canRedo={canRedo(history)}
          onUndo={doUndo}
          onRedo={doRedo}
        />
        <fieldset class="tool-group">
          <legend class="visually-hidden">Zoom</legend>
          <button
            type="button"
            class="tool"
            aria-disabled={zoom === 0 ? 'true' : undefined}
            onClick={() => zoom > 0 && setZoom(zoom - 1)}
          >
            Alejar
          </button>
          <button
            type="button"
            class="tool"
            aria-disabled={zoom === ZOOM_STEPS.length - 1 ? 'true' : undefined}
            onClick={() => zoom < ZOOM_STEPS.length - 1 && setZoom(zoom + 1)}
          >
            Acercar
          </button>
        </fieldset>
      </div>

      <MapCanvas
        map={shown}
        cellPx={cellPx}
        cursor={visibleCursor}
        label={`Plano de ${start.name}, ${shown.width} por ${shown.height} casillas`}
        describedBy={summaryId}
        onStrokeStart={strokeStart}
        onStrokeMove={strokeMove}
        onStrokeEnd={strokeEnd}
        onStrokeCancel={cancelStroke}
        onKeyDown={onKeyDown}
        onFocus={() => setCursorShown(true)}
        onBlur={() => setCursorShown(false)}
      />
      <p id={summaryId} class="map-summary">
        {summary}
      </p>
      <p class="visually-hidden" role="status" aria-live="polite">
        {heard.text}
        {heard.count % 2 === 1 ? '\u200b' : ''}
      </p>

      <div class="map-settings">
        <SizeForm
          key={`${present.width}x${present.height}`}
          width={present.width}
          height={present.height}
          onResize={(width, height) => apply(resizeMap(present, width, height))}
        />
        <FogSwitch fog={present.fog} onToggle={() => apply(toggleFog(present))} />
      </div>

      <details class="map-help">
        <summary>Atajos de teclado</summary>
        <ul>
          <li>
            Con el plano enfocado, las flechas mueven el cursor por las casillas y dicen qué hay en
            ellas.
          </li>
          <li>
            Mayús y una flecha ponen la herramienta de muros o puertas en ese lado de la casilla del
            cursor: arriba es el norte, a la derecha el este, abajo el sur, a la izquierda el oeste.
          </li>
          <li>Espacio o Intro pintan la casilla del cursor con el terreno elegido.</li>
          <li>
            M muro, P puerta, V ventana, S puerta secreta, G goma, T terreno; B cambia el pincel
            entre 1 y 3 casillas.
          </li>
          <li>Ctrl+Z deshace; Ctrl+Y o Ctrl+Mayús+Z rehacen.</li>
          <li>Con dos dedos se desplaza el plano; con un dedo o el ratón se dibuja.</li>
        </ul>
      </details>
    </div>
  );
}

function Editor({ id, userId }: { id: string; userId: string }) {
  const { maps } = useServices();
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    let current = true;
    setLoad({ status: 'loading' });
    loadEditor(maps, drafts, id).then((result) => {
      if (!current) return;
      setLoad(
        result.ok
          ? { status: 'ready', start: result.start }
          : { status: 'failed', message: result.message, orphan: result.orphan },
      );
    });
    return () => {
      current = false;
    };
  }, [maps, drafts, id, attempt]);

  if (load.status === 'loading') return <PageHeader title="Editor de mapas" />;
  if (load.status === 'failed') {
    return (
      <div class="page-narrow">
        <PageHeader title="Editor de mapas" />
        <p class="panel" role="alert">
          {load.message}
        </p>
        {load.orphan ? (
          <OrphanBar id={id} drafts={drafts} draft={load.orphan} />
        ) : (
          <button type="button" class="tool" onClick={() => setAttempt(attempt + 1)}>
            Reintentar
          </button>
        )}
      </div>
    );
  }
  return (
    <Workbench
      key={`${id}:${attempt}`}
      id={id}
      userId={userId}
      start={load.start}
      onDiscard={() => setAttempt(attempt + 1)}
    />
  );
}

export function MapEditor() {
  const { id } = useRoute().params as { id: string };
  if (!isMapId(id)) return <NotFound />;
  return (
    <MapsGate title="Editor de mapas">{(userId) => <Editor id={id} userId={userId} />}</MapsGate>
  );
}
