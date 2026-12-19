import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import type { StoredAsset } from '../../application/assets/AssetGateway';
import { defaultGrid, type Grid } from '../../application/board/editor/calibration';
import { describeMap } from '../../application/board/editor/describeMap';
import {
  createDraftStore,
  type MapDraftRecord,
  NEVER_SAVED,
  overwriteMap,
  type SaveOutcome,
  saveMap,
} from '../../application/board/editor/draftStore';
import {
  asDrawnInEditor,
  clearBackground,
  resizeMap,
  setAmbientLight,
  setBackground,
  setGrid,
  setGridShown,
  setWallsShown,
  toggleFog,
} from '../../application/board/editor/EditorCommand';
import {
  canRedo,
  canUndo,
  commit,
  redo,
  startHistory,
  undo,
} from '../../application/board/editor/EditorHistory';
import {
  isNewZone,
  pickAt,
  pickedMessage,
  type Selection,
  sameSelection,
  selectionExists,
  selectionName,
} from '../../application/board/editor/entities';
import { pressKey, shortcutOf } from '../../application/board/editor/keyboard';
import { type EditorStart, loadEditor } from '../../application/board/editor/loadEditor';
import { makeDoorsFindable, unfindableDoors } from '../../application/board/editor/secretDoors';
import { drawShape } from '../../application/board/editor/shapes';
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
  applyToolAt,
  DEFAULT_SETTINGS,
  dragsPieces,
  heldProp,
  isEdgeTool,
  isEntityTool,
  moveBlockedMessage,
  moveSelection,
  paintCellWith,
  paintEdgeWith,
  paintsAlongStroke,
  type ToolSettings,
} from '../../application/board/editor/tools';
import {
  fitView,
  type Inset,
  joinInsets,
  keepInReach,
  MAX_CELL_PX,
  MIN_CELL_PX,
  NO_INSET,
  type Size,
  stepZoom,
  type View,
  wholeInSight,
  zoomPercent,
} from '../../application/board/editor/viewport';
import { isMapId } from '../../application/board/mapCodec';
import { editorBack } from '../../application/navigation/dossierReturn';
import { browserStorage } from '../../application/shared/storage';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { GridMap, Light, MapToken, PlacedProp, Zone } from '../../domain/board/GridMap';
import { lightCell } from '../../domain/board/lights';
import { propsOf } from '../../domain/board/props';
import { PageHeader } from '../layout/PageHeader';
import { NotFound } from '../pages/NotFound';
import { useServices } from '../services/ServicesProvider';
import { ConfirmBar } from './ConfirmBar';
import { FloatingPanel } from './FloatingPanel';
import { GridCalibrator } from './GridCalibrator';
import { Inspector } from './Inspector';
import { EditorIcon } from './icons';
import { FIRST_VIEW, MapCanvas } from './MapCanvas';
import { MapsGate } from './MapsGate';
import { Minimap } from './Minimap';
import { OrphanBar } from './OrphanBar';
import { Shortcuts } from './Shortcuts';
import { AmbientLightPicker } from './tools/AmbientLightPicker';
import { BackgroundTool } from './tools/BackgroundTool';
import { FogSwitch } from './tools/FogSwitch';
import { HistoryBar } from './tools/HistoryBar';
import { SizeForm } from './tools/SizeForm';
import { ToolPalette } from './tools/ToolPalette';
import { useBackgroundImage } from './useBackgroundImage';
import './maps.css';

/** How far, in cells, a stroke must go before its direction is read. */
const AXIS_LOCK_CELLS = 0.5;

const DRAFT_LOST_MESSAGE =
  'Este navegador no deja guardar el borrador: guarda el mapa antes de cerrar la pestaña o se perderán los cambios.';
const GENERATED_MESSAGE =
  'Este mapa aún no está guardado: revísalo, cámbialo lo que quieras y pulsa Guardar para añadirlo a tu mapoteca.';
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
  /** The edges a wall tool has taken so far, for the preview. */
  run: EdgeAddress[];
  selection: Selection | null;
  /** How far inside the piece the grab was, in cells, when a token or a light is being dragged. */
  grab: { dx: number; dy: number } | null;
  message: string | null;
  /** What was said when the stroke began, for a drag that ends where it started. */
  pickMessage: string | null;
  /** What was picked when the stroke began. */
  before: Selection | null;
  /** The cell of a touch of the Elegir tool, so that a second touch on the same piece can go on to the one below it. */
  tapCell: Cell | null;
};

/** The panels that float over the plan from the buttons of the top bar. */
type Panel = 'properties' | 'help';

type MovableSelection = Selection & { type: 'token' | 'light' | 'prop' };

const sameCell = (a: Cell | null, b: Cell): boolean => a !== null && a.x === b.x && a.y === b.y;

const newId = (): string => crypto.randomUUID();

type Props = {
  id: string;
  start: EditorStart;
  userId: string;
  onDiscard(): void;
};

/** A cell of what is selected that is worth bringing into view: the piece's own, or the first of a zone. */
function anchorOf(map: GridMap, selection: Selection): Cell {
  if (selection.type === 'token') {
    const token = map.tokens.find((t) => t.id === selection.id) as MapToken;
    return { x: token.x, y: token.y };
  }
  if (selection.type === 'light') {
    return lightCell(map, map.lights.find((l) => l.id === selection.id) as Light);
  }
  if (selection.type === 'prop') {
    const prop = propsOf(map).find((p) => p.id === selection.id) as PlacedProp;
    return { x: prop.x, y: prop.y };
  }
  const first = (map.zones.find((z) => z.id === selection.id) as Zone).cells[0] as number;
  return { x: first % map.width, y: Math.floor(first / map.width) };
}

function Workbench({ id, start, userId, onDiscard }: Props) {
  const { maps } = useServices();
  const back = editorBack(useRoute().query);
  const drafts = useMemo(() => createDraftStore(browserStorage(), userId), [userId]);
  const [history, setHistory] = useState(() => startHistory(start.map));
  const [saved, setSaved] = useState<GridMap | null>(start.saved);
  const [base, setBase] = useState(start.baseUpdatedAt);
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_SETTINGS);
  const [cursor, setCursor] = useState<Cell>({ x: 0, y: 0 });
  const [cursorShown, setCursorShown] = useState(false);
  const [view, setView] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>({ width: 1280, height: 800 });
  const [run, setRun] = useState<EdgeAddress[]>([]);
  const [stroke, setStroke] = useState<GridMap | null>(null);
  const [picked, setPicked] = useState<Selection | null>(null);
  const [heard, setHeard] = useState({ text: '', count: 0 });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [orphaned, setOrphaned] = useState(false);
  const [draftKept, setDraftKept] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [focusPanel, setFocusPanel] = useState(0);
  const [focusName, setFocusName] = useState(0);
  const live = useRef<Stroke | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const propertiesButton = useRef<HTMLButtonElement>(null);
  const helpButton = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const zoomButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!zoomOpen) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.zoom-menu')) setZoomOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [zoomOpen]);

  useLayoutEffect(() => {
    const element = stage.current as HTMLDivElement;
    const place = () =>
      element.style.setProperty(
        '--stage-top',
        `${element.getBoundingClientRect().top + window.scrollY}px`,
      );
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);

  const present = history.present;
  const picture = useBackgroundImage(present.background?.assetId ?? null, attempt);
  const shown = stroke ?? present;
  const drawn = useMemo(() => asDrawnInEditor(shown, previewing), [shown, previewing]);
  const selection = picked && selectionExists(shown, picked) ? picked : null;
  const { cellPx } = view;
  const dirty = present !== saved;
  const layout: Layout = { width: shown.width, height: shown.height, cellPx };

  const zoomTo = (next: View) => setView(keepInReach(next, shown, screen));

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

  const apply = (map: GridMap) => setHistory((current) => commit(current, map));

  useEffect(() => {
    if (picked && !selectionExists(shown, picked)) setPicked(null);
  }, [shown, picked]);

  useEffect(() => {
    if (focusPanel > 0)
      ((page.current as HTMLElement).querySelector('.inspector h2') as HTMLElement).focus();
  }, [focusPanel]);

  useEffect(() => {
    if (focusName === 0) return;
    const field = (page.current as HTMLElement).querySelector(
      '[data-focus-target="zone-name"]',
    ) as HTMLInputElement;
    field.focus();
    field.select();
  }, [focusName]);

  const closeInspector = () => {
    setPicked(null);
    ((page.current as HTMLElement).querySelector('.map-canvas') as HTMLCanvasElement).focus();
  };

  const cancelStroke = () => {
    live.current = null;
    setStroke(null);
    setRun([]);
  };
  const doUndo = () => {
    cancelStroke();
    setPicked(null);
    setHistory(undo);
  };
  const doRedo = () => {
    cancelStroke();
    setPicked(null);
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
      setRun([]);
      setPicked(null);
      setHistory(shortcut === 'undo' ? undo : redo);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const paintRun = (current: Stroke, from: Point, to: Point, map: GridMap): GridMap => {
    const edges = edgesAlong(
      from,
      to,
      layout,
      snapTolerance(cellPx),
      current.axis as EdgeAddress['axis'],
    );
    current.run.push(...edges);
    setRun([...current.run]);
    return edges.reduce((painted, edge) => paintEdgeWith(painted, settings, edge), map);
  };

  const cellOf = (point: Point): Cell | null => cellsAlong(point, point, layout)[0] ?? null;

  const entityStart = (point: Point) => {
    const cell = cellOf(point);
    if (!cell) return;
    const outcome = applyToolAt(present, settings, cell, selection, newId, 'keep');
    const piece = dragsPieces(settings) ? outcome.selection : null;
    const origin =
      piece?.type === 'token'
        ? present.tokens.find((token) => token.id === piece.id)
        : piece?.type === 'light'
          ? present.lights.find((light) => light.id === piece.id)
          : piece?.type === 'prop'
            ? propsOf(present).find((prop) => prop.id === piece.id)
            : undefined;
    live.current = {
      base: present,
      map: outcome.map,
      origin: point,
      last: point,
      axis: null,
      run: [],
      selection: outcome.selection,
      grab: origin ? { dx: cell.x - origin.x, dy: cell.y - origin.y } : null,
      message: outcome.message,
      pickMessage: outcome.message,
      before: selection,
      tapCell: settings.tool === 'select' ? cell : null,
    };
    setPicked(outcome.selection);
    setStroke(outcome.map);
  };

  const entityMove = (current: Stroke, point: Point) => {
    if (settings.tool === 'zone') {
      const from = cellOf(current.last);
      const fresh = cellsAlong(current.last, point, layout).filter(
        (cell) => cell.x !== from?.x || cell.y !== from?.y,
      );
      for (const cell of fresh) {
        const outcome = applyToolAt(current.map, settings, cell, current.selection, newId);
        current.map = outcome.map;
        current.selection = outcome.selection;
        current.message = outcome.message;
      }
    } else if (current.grab && current.selection) {
      const cell = cellOf(point);
      if (cell) {
        const to = { x: cell.x - current.grab.dx, y: cell.y - current.grab.dy };
        current.map = moveSelection(current.base, current.selection, to);
        current.message =
          current.map === current.base
            ? moveBlockedMessage(current.base, current.selection as MovableSelection, to) ||
              current.pickMessage
            : `«${selectionName(current.map, current.selection)}» movido.`;
      }
    }
    current.last = point;
    setPicked(current.selection);
    setStroke(current.map);
  };

  const shapeStroke = (current: Stroke, point: Point) => {
    const outcome = drawShape(current.base, settings, current.origin, point, cellPx);
    current.map = outcome.map;
    current.message = outcome.message;
    current.last = point;
    setStroke(outcome.map);
  };

  const strokeStart = (point: Point) => {
    if (settings.tool === 'shape') {
      live.current = {
        base: present,
        map: present,
        origin: point,
        last: point,
        axis: null,
        run: [],
        selection: null,
        grab: null,
        message: null,
        pickMessage: null,
        before: null,
        tapCell: null,
      };
      shapeStroke(live.current, point);
      return;
    }
    if (isEntityTool(settings.tool)) {
      entityStart(point);
      return;
    }
    let map = present;
    const taken: EdgeAddress[] = [];
    if (isEdgeTool(settings.tool)) {
      const edge = snapToEdge(point, layout, snapTolerance(cellPx));
      if (edge) {
        map = paintEdgeWith(map, settings, edge);
        taken.push(edge);
      }
    } else {
      map = cellsAlong(point, point, layout).reduce(
        (current, cell) => paintCellWith(current, settings, cell),
        map,
      );
    }
    live.current = {
      base: present,
      map,
      origin: point,
      last: point,
      axis: null,
      run: taken,
      selection: null,
      grab: null,
      message: null,
      pickMessage: null,
      before: null,
      tapCell: null,
    };
    setStroke(map);
    setRun(taken);
  };

  const strokeMove = (point: Point) => {
    const current = live.current;
    if (!current) return;
    if (settings.tool === 'shape') {
      shapeStroke(current, point);
      return;
    }
    if (isEntityTool(settings.tool)) {
      entityMove(current, point);
      return;
    }
    if (isEdgeTool(settings.tool)) {
      if (current.axis === null) {
        const far = Math.hypot(point.x - current.origin.x, point.y - current.origin.y);
        const axis = far < cellPx * AXIS_LOCK_CELLS ? null : dominantAxis(current.origin, point);
        if (axis === null) {
          current.last = point;
          return;
        }
        current.axis = axis;
        current.run = [];
        current.map = paintRun(current, current.origin, point, current.base);
      } else {
        current.map = paintRun(current, current.last, point, current.map);
      }
    } else if (paintsAlongStroke(settings)) {
      current.map = cellsAlong(current.last, point, layout).reduce(
        (map, cell) => paintCellWith(map, settings, cell),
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
    setRun([]);
    if (!current) return;
    apply(current.map);
    const { tapCell } = current;
    const again =
      tapCell !== null &&
      current.selection !== null &&
      current.map === current.base &&
      sameSelection(current.before, current.selection) &&
      sameCell(cellOf(current.last), tapCell);
    const final = again
      ? pickAt(present, tapCell as Cell, current.selection, 'next')
      : current.selection;
    if (again) {
      setPicked(final);
      say(pickedMessage(present, final as Selection));
    } else if (isNewZone(present, final)) {
      say('Zona nueva: escribe su nombre.');
    } else if (current.message) say(current.message);
    if (isNewZone(present, final)) {
      setFocusName((count) => count + 1);
    } else if (isEntityTool(settings.tool) && final && !sameSelection(final, current.before)) {
      setFocusPanel((count) => count + 1);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === '?') {
      event.preventDefault();
      setPanel('help');
      return;
    }
    const outcome = pressKey(
      { map: present, cursor, settings, selection },
      { key: event.key, shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey },
      newId,
    );
    if (!outcome.handled) return;
    event.preventDefault();
    setCursor(outcome.cursor);
    setCursorShown(true);
    setSettings(outcome.settings);
    setPicked(outcome.selection);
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

  const rectOf = (selector: string) =>
    (
      (stage.current as HTMLDivElement).querySelector(selector) as HTMLElement
    ).getBoundingClientRect();

  /**
   * The room the chrome takes over the plan: the top bar across the top; the tool rail down the left
   * side or, on a phone, along the bottom; and the status line, when it shows, along the bottom.
   */
  const chromeInset = (): Inset => {
    const box = (stage.current as HTMLDivElement).getBoundingClientRect();
    const bar = rectOf('.map-topbar');
    const rail = rectOf('.map-rail');
    const status = rectOf('.map-status');
    const across = rail.width > rail.height;
    return {
      top: bar.bottom - box.top,
      right: 0,
      bottom: Math.max(
        across ? box.bottom - rail.top : 0,
        status.height > 0 ? box.bottom - status.top : 0,
      ),
      left: across ? 0 : rail.right - box.left,
    };
  };

  /** The room the inspector takes, when it is open: down the right side or, as a sheet, along the bottom. */
  const inspectorInset = (): Inset => {
    const box = (stage.current as HTMLDivElement).getBoundingClientRect();
    const inspector = rectOf('.inspector');
    if (!(inspector.width > 0)) return NO_INSET;
    const sheet = inspector.width > box.width / 2;
    return {
      top: 0,
      right: sheet ? 0 : box.right - inspector.left,
      bottom: sheet ? box.bottom - inspector.top : 0,
      left: 0,
    };
  };

  const fitInset = (): Inset => joinInsets(chromeInset(), inspectorInset());

  // When the inspector opens or closes while the whole plan is in sight, the plan is fitted again to the
  // room left, so that it never hides under the inspector and takes the room back when it closes; a
  // stroke in progress is left alone, and the fit waits for it to end.
  const inspectorOpen = selection !== null;
  const wasOpen = useRef(inspectorOpen);
  const inspectorRoom = useRef<Inset>(NO_INSET);
  const stroking = stroke !== null;
  useLayoutEffect(() => {
    if (wasOpen.current === inspectorOpen || stroking) return;
    wasOpen.current = inspectorOpen;
    if (inspectorOpen) inspectorRoom.current = inspectorInset();
    const chrome = chromeInset();
    const room = joinInsets(chrome, inspectorRoom.current);
    const [before, after] = inspectorOpen ? [chrome, room] : [room, chrome];
    if (room !== chrome && wholeInSight(view, shown, screen, before)) {
      setView(fitView(shown, screen, after));
    }
  }, [inspectorOpen, stroking]);

  const closePanel = () => {
    const trigger = panel === 'properties' ? propertiesButton : helpButton;
    setPanel(null);
    (trigger.current as HTMLButtonElement).focus();
  };

  const uploaded = (asset: StoredAsset) => {
    apply(setBackground(present, asset.id, defaultGrid(present, asset)));
    setCalibrating(true);
    say('Imagen de fondo subida. Calibra la rejilla sobre el dibujo.');
  };
  const calibrated = (grid: Grid) => {
    setCalibrating(false);
    apply(setGrid(present, grid));
    say('Rejilla calibrada sobre el fondo.');
    closePanel();
  };
  const cancelCalibration = () => {
    setCalibrating(false);
    (propertiesButton.current as HTMLButtonElement).focus();
  };
  const changeGridShown = (on: boolean) => {
    apply(setGridShown(present, on));
    say(
      on
        ? 'La mesa mostrará la rejilla de Bedian.'
        : 'La mesa ya no mostrará la rejilla de Bedian, solo la de la imagen.',
    );
  };
  const changeWallsShown = (on: boolean) => {
    apply(setWallsShown(present, on));
    say(
      on
        ? 'La mesa dibujará los muros de Bedian.'
        : 'La mesa ya no dibujará los muros de Bedian, solo las puertas.',
    );
  };
  const removeBackground = () => {
    apply(clearBackground(present));
    say('Fondo quitado.');
  };
  const togglePanel = (which: Panel) => (panel === which ? closePanel() : setPanel(which));

  return (
    <div class="map-editor" ref={page}>
      <div class="map-stage" ref={stage}>
        <MapCanvas
          map={drawn}
          background={picture.status === 'ready' ? picture.image : null}
          view={view}
          onView={setView}
          onScreen={setScreen}
          fitInset={fitInset}
          tool={settings.tool}
          held={heldProp(settings)}
          run={run}
          cursor={visibleCursor}
          selection={selection}
          reveal={selection && !stroke ? anchorOf(shown, selection) : null}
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

        <div class="map-topbar">
          <div class="map-title">
            <a class="map-back" href={back.href}>
              <EditorIcon name="back" size={18} />
              {back.label}
            </a>
            <PageHeader title={start.name} />
            <p class="map-state" role="status" data-dirty={dirty ? 'true' : undefined}>
              {dirty ? 'Cambios sin guardar' : 'Todo guardado'}
            </p>
          </div>
          <div class="map-topbar-centre">
            <HistoryBar
              canUndo={canUndo(history)}
              canRedo={canRedo(history)}
              onUndo={doUndo}
              onRedo={doRedo}
            />
            <div class="zoom-menu">
              <button
                type="button"
                class="icon-button zoom-toggle"
                ref={zoomButton}
                aria-label="Zoom"
                aria-expanded={zoomOpen}
                aria-controls="map-zoom"
                onClick={() => setZoomOpen(!zoomOpen)}
              >
                <EditorIcon name="zoomIn" />
              </button>
              <fieldset
                class="bar-group zoom-group"
                id="map-zoom"
                data-open={zoomOpen ? 'true' : undefined}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || !zoomOpen) return;
                  event.preventDefault();
                  setZoomOpen(false);
                  (zoomButton.current as HTMLButtonElement).focus();
                }}
              >
                <legend class="visually-hidden">Zoom</legend>
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Alejar"
                  aria-disabled={cellPx <= MIN_CELL_PX ? 'true' : undefined}
                  aria-keyshortcuts="-"
                  data-tip="Alejar · −"
                  onClick={() => cellPx > MIN_CELL_PX && zoomTo(stepZoom(view, -1, screen))}
                >
                  <EditorIcon name="zoomOut" />
                </button>
                <output class="zoom-readout" aria-label="Zoom">
                  {zoomPercent(cellPx)} %
                </output>
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Acercar"
                  aria-disabled={cellPx >= MAX_CELL_PX ? 'true' : undefined}
                  aria-keyshortcuts="+"
                  data-tip="Acercar · +"
                  onClick={() => cellPx < MAX_CELL_PX && zoomTo(stepZoom(view, 1, screen))}
                >
                  <EditorIcon name="zoomIn" />
                </button>
                <button
                  type="button"
                  class="icon-button"
                  aria-label="Ajustar"
                  aria-keyshortcuts="0"
                  data-tip="Ver todo el plano · 0"
                  onClick={() => zoomTo(fitView(shown, screen, fitInset()))}
                >
                  <EditorIcon name="fit" />
                </button>
              </fieldset>
            </div>
          </div>
          <div class="map-topbar-end">
            <button
              type="button"
              class="icon-button"
              ref={propertiesButton}
              aria-label="Propiedades del mapa"
              aria-expanded={panel === 'properties'}
              aria-controls={panel === 'properties' ? 'map-properties' : undefined}
              data-tip="Tamaño, niebla y fondo"
              onClick={() => togglePanel('properties')}
            >
              <EditorIcon name="properties" />
            </button>
            <button
              type="button"
              class="icon-button"
              ref={helpButton}
              aria-label="Atajos de teclado"
              aria-keyshortcuts="?"
              aria-expanded={panel === 'help'}
              aria-controls={panel === 'help' ? 'map-shortcuts' : undefined}
              data-tip="Atajos · ?"
              onClick={() => togglePanel('help')}
            >
              <EditorIcon name="help" />
            </button>
            <div class="map-editor-save">
              {dirty && saved !== null ? (
                <button type="button" class="tool" onClick={() => setConfirmDiscard(true)}>
                  Descartar cambios
                </button>
              ) : null}
              <button
                type="button"
                class={dirty ? 'tool tool-primary' : 'tool tool-quiet'}
                aria-disabled={!dirty || saving ? 'true' : undefined}
                onClick={save}
              >
                Guardar
              </button>
            </div>
          </div>
        </div>

        <ToolPalette
          settings={settings}
          activeZone={selection?.type === 'zone' ? selectionName(shown, selection) : null}
          unfindable={unfindableDoors(present)}
          onChange={setSettings}
          onNewZone={() => selection?.type === 'zone' && setPicked(null)}
          onFindable={() => {
            const found = makeDoorsFindable(present, newId);
            const made = found.zones.length - present.zones.length;
            apply(found);
            say(
              made === 1
                ? 'Se ha creado una zona para encontrar la puerta secreta.'
                : `Se han creado ${made} zonas para encontrar las puertas secretas.`,
            );
          }}
        />

        <div class="map-notices">
          {base === NEVER_SAVED ? <p class="form-note">{GENERATED_MESSAGE}</p> : null}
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
        </div>

        {panel === 'properties' ? (
          <FloatingPanel id="map-properties" title="Propiedades del mapa" onClose={closePanel}>
            <p class="panel-lead">{summary}</p>
            <SizeForm
              key={`${present.width}x${present.height}`}
              width={present.width}
              height={present.height}
              onResize={(width, height) => apply(resizeMap(present, width, height))}
            />
            <FogSwitch fog={present.fog} onToggle={() => apply(toggleFog(present))} />
            <AmbientLightPicker
              value={present.ambientLight}
              onChange={(light) => apply(setAmbientLight(present, light))}
            />
            <section class="panel-section" aria-labelledby="map-background-title">
              <h3 id="map-background-title">Imagen de fondo</h3>
              <BackgroundTool
                map={present}
                background={picture}
                onUploaded={uploaded}
                onCalibrate={() => setCalibrating(true)}
                onGridShown={changeGridShown}
                onWallsShown={changeWallsShown}
                previewing={previewing}
                onPreview={setPreviewing}
                onRemove={removeBackground}
                onRetry={() => setAttempt(attempt + 1)}
              />
            </section>
          </FloatingPanel>
        ) : null}

        {panel === 'help' ? (
          <FloatingPanel
            id="map-shortcuts"
            title="Atajos de teclado"
            class="shortcuts-panel"
            onClose={closePanel}
          >
            <Shortcuts />
          </FloatingPanel>
        ) : null}

        {calibrating && picture.status === 'ready' ? (
          <GridCalibrator
            image={picture.image}
            map={present}
            grid={present.grid}
            onApply={calibrated}
            onCancel={cancelCalibration}
          />
        ) : null}

        <Inspector map={present} selection={selection} onApply={apply} onClose={closeInspector} />
        <Minimap map={shown} view={view} screen={screen} onView={setView} />
        <p class="map-heard" role="status" aria-live="polite">
          {heard.text}
          {heard.count % 2 === 1 ? '\u200b' : ''}
        </p>
      </div>
      <p id={summaryId} class="visually-hidden">
        {summary}
      </p>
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
