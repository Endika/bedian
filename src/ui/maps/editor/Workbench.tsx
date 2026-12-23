import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Grid } from '../../../application/board/editor/calibration';
import { describeMap } from '../../../application/board/editor/describeMap';
import { asDrawnInEditor, setGrid } from '../../../application/board/editor/EditorCommand';
import {
  canRedo,
  canUndo,
  commit,
  redo,
  startHistory,
  undo,
} from '../../../application/board/editor/EditorHistory';
import {
  anchorOf,
  type Selection,
  selectionExists,
  selectionName,
} from '../../../application/board/editor/entities';
import { pressKey, shortcutOf } from '../../../application/board/editor/keyboard';
import type { EditorStart } from '../../../application/board/editor/loadEditor';
import { makeDoorsFindable, unfindableDoors } from '../../../application/board/editor/secretDoors';
import {
  DEFAULT_SETTINGS,
  heldProp,
  type ToolSettings,
} from '../../../application/board/editor/tools';
import { fitView, keepInReach, stepZoom } from '../../../application/board/editor/viewport';
import type { Cell } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import { GridCalibrator } from '../calibrator/GridCalibrator';
import { FloatingPanel } from '../FloatingPanel';
import { Inspector } from '../inspector/Inspector';
import { MapCanvas } from '../MapCanvas';
import { Minimap } from '../Minimap';
import { Shortcuts } from '../Shortcuts';
import { HistoryBar } from '../tools/HistoryBar';
import { ToolPalette } from '../tools/ToolPalette';
import { useBackgroundImage } from '../useBackgroundImage';
import { EditorNotices } from './EditorNotices';
import { EditorTopBar, type Panel, SHORTCUTS_ID } from './EditorTopBar';
import { MapProperties } from './MapProperties';
import { useMapSave } from './useMapSave';
import { usePlanView } from './usePlanView';
import { useStroke } from './useStroke';
import { ZoomMenu } from './ZoomMenu';

const SUMMARY_ID = 'map-summary';

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);

const newId = (): string => crypto.randomUUID();

type Props = {
  id: string;
  start: EditorStart;
  userId: string;
  onDiscard(): void;
};

/** The editor of a map that has been read: the plan, the tools over it and what is known of what is picked. */
export function Workbench({ id, start, userId, onDiscard }: Props) {
  const [history, setHistory] = useState(() => startHistory(start.map));
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_SETTINGS);
  const [cursor, setCursor] = useState<Cell>({ x: 0, y: 0 });
  const [cursorShown, setCursorShown] = useState(false);
  const [picked, setPicked] = useState<Selection | null>(null);
  const [heard, setHeard] = useState({ text: '', count: 0 });
  const [discarding, setDiscarding] = useState(false);
  const [focusPanel, setFocusPanel] = useState(0);
  const [focusName, setFocusName] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const propertiesButton = useRef<HTMLButtonElement>(null);
  const helpButton = useRef<HTMLButtonElement>(null);

  const { present } = history;
  const picture = useBackgroundImage(present.background?.assetId ?? null, attempt);
  const apply = (map: GridMap) => setHistory((current) => commit(current, map));
  const announce = (text: string) => setHeard((now) => ({ text, count: now.count + 1 }));
  const save = useMapSave({
    id,
    start,
    userId,
    present,
    onSaved: () => announce('Mapa guardado.'),
    onDiscard,
  });

  const pointer = useStroke({
    onPick: setPicked,
    onEnd({ map, picked: second, message, next }) {
      apply(map);
      if (second !== undefined) setPicked(second);
      if (message) announce(message);
      if (next === 'name') setFocusName((count) => count + 1);
      if (next === 'inspect') setFocusPanel((count) => count + 1);
    },
  });
  const { stroke } = pointer;
  const shown = stroke?.map ?? present;
  const drawn = useMemo(() => asDrawnInEditor(shown, previewing), [shown, previewing]);
  const selection = picked && selectionExists(shown, picked) ? picked : null;
  const { view, setView, screen, setScreen, fitInset } = usePlanView({
    stage,
    shown,
    inspectorOpen: selection !== null,
    stroking: stroke !== null,
  });
  const hand = { settings, cellPx: view.cellPx, newId };
  const summary = describeMap(shown);
  const visibleCursor =
    cursorShown && cursor.x < shown.width && cursor.y < shown.height ? cursor : null;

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

  const stepHistory = (step: typeof undo) => {
    pointer.cancel();
    setPicked(null);
    setHistory(step);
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
      stepHistory(shortcut === 'undo' ? undo : redo);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    announce(outcome.message);
  };

  const closePanel = () => {
    const trigger = panel === 'properties' ? propertiesButton : helpButton;
    setPanel(null);
    (trigger.current as HTMLButtonElement).focus();
  };

  const closeInspector = () => {
    setPicked(null);
    ((page.current as HTMLElement).querySelector('.map-canvas') as HTMLCanvasElement).focus();
  };

  const findDoors = () => {
    const found = makeDoorsFindable(present, newId);
    const made = found.zones.length - present.zones.length;
    apply(found);
    announce(
      made === 1
        ? 'Se ha creado una zona para encontrar la puerta secreta.'
        : `Se han creado ${made} zonas para encontrar las puertas secretas.`,
    );
  };

  const calibrated = (grid: Grid) => {
    setCalibrating(false);
    apply(setGrid(present, grid));
    announce('Rejilla calibrada sobre el fondo.');
    closePanel();
  };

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
          run={stroke?.run}
          cursor={visibleCursor}
          selection={selection}
          reveal={selection && !stroke ? anchorOf(shown, selection) : null}
          label={`Plano de ${start.name}, ${shown.width} por ${shown.height} casillas`}
          describedBy={SUMMARY_ID}
          onStrokeStart={(point) => pointer.start(present, selection, point, hand)}
          onStrokeMove={(point) => pointer.move(point, hand)}
          onStrokeEnd={() => pointer.end(hand)}
          onStrokeCancel={pointer.cancel}
          onKeyDown={onKeyDown}
          onFocus={() => setCursorShown(true)}
          onBlur={() => setCursorShown(false)}
        />

        <EditorTopBar
          title={start.name}
          save={save}
          panel={panel}
          propertiesButton={propertiesButton}
          helpButton={helpButton}
          onPanel={(which) => (panel === which ? closePanel() : setPanel(which))}
          onDiscard={() => setDiscarding(true)}
        >
          <HistoryBar
            canUndo={canUndo(history)}
            canRedo={canRedo(history)}
            onUndo={() => stepHistory(undo)}
            onRedo={() => stepHistory(redo)}
          />
          <ZoomMenu
            cellPx={view.cellPx}
            onStep={(by) => setView(keepInReach(stepZoom(view, by, screen), shown, screen))}
            onFit={() => setView(keepInReach(fitView(shown, screen, fitInset()), shown, screen))}
          />
        </EditorTopBar>

        <ToolPalette
          settings={settings}
          activeZone={selection?.type === 'zone' ? selectionName(shown, selection) : null}
          unfindable={unfindableDoors(present)}
          onChange={setSettings}
          onNewZone={() => selection?.type === 'zone' && setPicked(null)}
          onFindable={findDoors}
        />

        <EditorNotices
          id={id}
          stale={start.stale}
          save={save}
          discarding={discarding}
          onKeepEditing={() => setDiscarding(false)}
        />

        {panel === 'properties' ? (
          <MapProperties
            map={present}
            summary={summary}
            background={picture}
            previewing={previewing}
            onApply={apply}
            announce={announce}
            onPreview={setPreviewing}
            onCalibrate={() => setCalibrating(true)}
            onRetry={() => setAttempt(attempt + 1)}
            onClose={closePanel}
          />
        ) : null}

        {panel === 'help' ? (
          <FloatingPanel
            id={SHORTCUTS_ID}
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
            onCancel={() => {
              setCalibrating(false);
              (propertiesButton.current as HTMLButtonElement).focus();
            }}
          />
        ) : null}

        <Inspector map={present} selection={selection} onApply={apply} onClose={closeInspector} />
        <Minimap map={shown} view={view} screen={screen} onView={setView} />
        <p class="map-heard" role="status" aria-live="polite">
          {heard.text}
          {heard.count % 2 === 1 ? '\u200b' : ''}
        </p>
      </div>
      <p id={SUMMARY_ID} class="visually-hidden">
        {summary}
      </p>
    </div>
  );
}
