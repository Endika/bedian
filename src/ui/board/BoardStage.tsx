import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, shownFaceKey } from '../../application/assets/portraitFace';
import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import {
  fitView,
  keepInReach,
  MAX_CELL_PX,
  MIN_CELL_PX,
  NO_INSET,
  type Size,
  stepZoom,
  type View,
  zoomPercent,
} from '../../application/board/editor/viewport';
import { searchWhy } from '../../application/board/secrets/searchText';
import { anchorOf } from '../../application/board/secrets/zoneCells';
import { barMarks, barsSummary } from '../../application/board/table/barMarks';
import { buildScene } from '../../application/board/table/boardScene';
import {
  castOffer,
  MAP_TOOLS_LABEL,
  mapToolsShown,
} from '../../application/board/table/boardToolbar';
import { centerOn, startView } from '../../application/board/table/centerView';
import { conditionMarks, conditionsSummary } from '../../application/board/table/conditionMarks';
import { edgeSegment } from '../../application/board/table/edgeSegment';
import { hpMarks, hpSummary } from '../../application/board/table/hitPointBars';
import { MENU_WIDTH, menuHeight, menuPosition } from '../../application/board/table/menuPosition';
import {
  AMBIENT_COMBAT_TIP,
  AMBIENT_TIP,
  FREE_MOVE_NOTE,
  FREE_MOVE_OFF_TIP,
  FREE_MOVE_ON_TIP,
  GM_KEYBOARD_HELP,
  KEYBOARD_HELP,
} from '../../application/board/table/tableMessages';
import { leaveNotice } from '../../application/board/table/tokenMenu';
import type { LastMove } from '../../application/board/table/undo';
import {
  activeViewer,
  GM_VIEWER,
  type ViewpointOption,
  viewpointInitial,
  viewpointOptions,
} from '../../application/board/table/viewpoints';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { Seat } from '../../application/campaign/CampaignSeats';
import type { CombatView } from '../../application/combat/CombatGateway';
import { inTurnIds } from '../../application/combat/turnOfCombat';
import type { Frame } from '../../application/effects/effectPlan';
import { askEvery, movesBoard } from '../../application/table/noticeRules';
import { createSpeakers } from '../../application/table/speakers';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { EdgeAddress } from '../../domain/board/edges';
import type { BarColors } from '../../domain/campaign/barColors';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { TurnActs } from '../combat/useCombat';
import { EditorIcon } from '../maps/icons';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import { Minimap } from '../maps/Minimap';
import { useBackgroundImage } from '../maps/useBackgroundImage';
import { type Portraits, usePortraits } from './usePortraits';
import '../maps/maps.css';
import './tableBoard.css';
import { asksCover } from '../../application/board/table/tokenMenu';
import { AreaBar } from './AreaBar';
import { EdgesPanel } from './EdgesPanel';
import { FogPanel } from './FogPanel';
import { isNarrow, opensWide } from './opensWide';
import { PieceOverlay } from './PieceOverlay';
import { PiecesPanel } from './PiecesPanel';
import { RouteBar } from './RouteBar';
import { SecretDoorMenu } from './SecretDoorMenu';
import { SecretOverlay } from './SecretOverlay';
import { SecretsPanel } from './SecretsPanel';
import { SpeechBubbles } from './SpeechBubbles';
import { TokenMenu } from './TokenMenu';
import { useBoardView } from './useBoardView';
import { useGmTools } from './useGmTools';
import { type Blows, useHeldHitPoints } from './useHeldHitPoints';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';
import { useSearch } from './useSearch';
import { useSeats } from './useSeats';
import { useSecrets } from './useSecrets';
import { useSpeechBubbles } from './useSpeechBubbles';
import { type Aim, useTableControl } from './useTableControl';
import { useTransient } from './useTransient';

/** How often the table asks the server again while the page is on screen. */
export const REFRESH_MS = 5000;

/** How long what the table says stays on screen; the screen reader has it already by then. */
const STATUS_MS = 5000;
/** How many entries tall the menu of attacking or of a saving throw is taken to be: it scrolls inside when it is taller. */
const ACTS_ITEMS = 12;
/** How tall the form of a disguise is, in entries of the menu. */
const DISGUISE_ITEMS = 12;

/** Where the menu of a token opens, beside the token as it is seen. */
function menuAt(view: View, screen: Size, token: BoardToken, items: number) {
  const box = {
    x: token.x * view.cellPx + view.x,
    y: token.y * view.cellPx + view.y,
    width: token.size * view.cellPx,
    height: token.size * view.cellPx,
  };
  return menuPosition(box, { width: MENU_WIDTH, height: menuHeight(items) }, screen);
}

/** Where the choice for a secret door opens, beside the door as it is seen. */
function secretMenuAt(view: View, screen: Size, mapWidth: number, edge: EdgeAddress) {
  const { x1, y1, x2, y2 } = edgeSegment(mapWidth, edge);
  const box = {
    x: x1 * view.cellPx + view.x,
    y: y1 * view.cellPx + view.y,
    width: (x2 - x1) * view.cellPx,
    height: (y2 - y1) * view.cellPx,
  };
  return menuPosition(box, { width: MENU_WIDTH, height: menuHeight(2) }, screen);
}

const NO_SCREEN: Size = { width: 0, height: 0 };
const fitInset = () => NO_INSET;

/** What the board shows at this moment: the view of the person, and what it draws and covers. */
export type BoardFrame = Frame & { view: View };

/** What goes over the board, given the tokens it shows, how it looks now and the pictures of its tokens; the table puts its die and its effects there. */
export type BoardOverlay = (
  tokens: readonly BoardToken[],
  frame: BoardFrame,
  portraits: Portraits,
) => ComponentChildren;

type Props = {
  board: BoardSummary;
  campaignId: string;
  userId: string;
  role: CampaignRole | null;
  /** What distances are shown in at this table. */
  unit: DistanceUnit;
  /** The colours of the three bars of a token at this table. */
  barColors: BarColors;
  /** Drawn over the map and its pieces, without taking clicks. */
  overlay?: BoardOverlay | undefined;
  /** The blows of the fight, when the board draws them: a bar then drops with its blow. */
  blows?: Blows | undefined;
  /** Told when a board is on screen, and when it goes: the table keeps its die elsewhere while there is none. */
  onShown?: ((shown: boolean) => void) | undefined;
  /** The seats of the table, which give each speaker its colour. */
  tableSeats?: readonly Seat[] | undefined;
  /** Told the tokens of the board that is shown, so that the chat gives them the same colours. */
  onTokens?: ((tokens: readonly BoardToken[]) => void) | undefined;
  /** Told the feet of a cell of the map that is shown, for the distances the combat tells. */
  onCellFeet?: ((feet: number) => void) | undefined;
  /** Told where the table is looked from (`'gm'`, `'party'` or a person), which decides what the chat and the combat show. */
  onLookingFrom?: ((viewer: string) => void) | undefined;
  /** Where the game master looks from until they choose; the table decides it, as a solo game opens as the party. */
  opening: string;
  /** Told which token the person has selected, or `null` when none: the chat speaks through it. */
  onSelected?: ((tokenId: string | null) => void) | undefined;
  /** Told which token the person asked the sheet of; the table opens it. */
  onSheet?: ((token: BoardToken) => void) | undefined;
  /** The combat of the table, if there is one: the creature in turn is ringed and walks what is left of its turn. */
  combat?: CombatView | null | undefined;
  /** What the menu of a creature in turn asks of the combat. */
  turnActs?: TurnActs | null | undefined;
  /** Set while the person chooses the target of an attack: a tap on a creature is that choice. */
  aim?: Aim | null | undefined;
};

/** One board of the table, as the person is shown it: loaded from the server, refreshed, and worked with their own pieces. */
export function BoardStage({
  board,
  campaignId,
  userId,
  role,
  unit,
  barColors,
  overlay,
  blows,
  onShown,
  tableSeats,
  onTokens,
  onCellFeet,
  onSelected,
  onLookingFrom,
  opening,
  onSheet,
  combat,
  turnActs,
  aim,
}: Props) {
  const [chosen, setChosen] = useState<string | null>(null);
  const seats = useSeats(campaignId, role === 'gm', REFRESH_MS);
  const viewer = activeViewer(role, chosen ?? opening, seats);
  const { view, error, reload } = useBoardView(board.id, viewer);
  const link = useLiveRefresh(
    campaignId,
    (notice) => movesBoard(notice, board.id, view?.version ?? 0),
    reload,
  );
  useRefreshWhileVisible(reload, askEvery(link, REFRESH_MS));
  if (!view) {
    return error ? (
      <div class="panel" role="alert">
        <p>{error}</p>
        <button type="button" class="cta" onClick={reload}>
          Reintentar
        </button>
      </div>
    ) : (
      <p class="panel" role="status">
        Abriendo el tablero…
      </p>
    );
  }
  return (
    <LoadedStage
      board={board}
      campaignId={campaignId}
      userId={userId}
      role={role}
      unit={unit}
      barColors={barColors}
      overlay={overlay}
      blows={blows}
      onShown={onShown}
      tableSeats={tableSeats}
      onTokens={onTokens}
      onCellFeet={onCellFeet}
      onSelected={onSelected}
      onLookingFrom={onLookingFrom}
      onSheet={onSheet}
      combat={combat}
      turnActs={turnActs}
      aim={aim}
      seats={seats}
      viewer={viewer}
      onViewer={setChosen}
      view={view}
      error={error}
      reload={reload}
    />
  );
}

const NO_SEATS: readonly Seat[] = [];

type LoadedProps = Omit<Props, 'opening'> & {
  view: ViewAnswer;
  seats: readonly Seat[];
  viewer: string;
  onViewer(viewer: string): void;
  error: string | null;
  reload(): Promise<void>;
};

function LoadedStage({
  board,
  campaignId,
  userId,
  role,
  unit,
  barColors,
  overlay,
  blows,
  onShown,
  tableSeats = NO_SEATS,
  onTokens,
  onCellFeet,
  onSelected,
  onLookingFrom,
  onSheet,
  combat = null,
  turnActs = null,
  aim = null,
  seats,
  viewer,
  onViewer,
  view,
  error,
  reload,
}: LoadedProps) {
  const [attempt, setAttempt] = useState(0);
  const shown = useRef(onShown);
  shown.current = onShown;
  useEffect(() => {
    shown.current?.(true);
    return () => shown.current?.(false);
  }, []);
  const options = viewpointOptions(seats);
  const [seen, setSeen] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>(NO_SCREEN);
  const picture = useBackgroundImage(view.map.background?.assetId ?? null, attempt);
  const portraits = usePortraits(
    view.tokens.flatMap((token) => [faceKey(token), shownFaceKey(token)]),
  );
  const scene = useMemo(() => buildScene(view, board.name, userId), [view, board.name, userId]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [freeMove, setFreeMove] = useState(false);
  const [panelOpen, setPanelOpen] = useState(opensWide);
  const control = useTableControl({
    board,
    view,
    scene,
    userId,
    role,
    unit,
    freeMove: role === 'gm' && freeMove,
    cellPx: seen.cellPx,
    combat,
    aim,
    reload,
    onMoved: setLastMove,
    onChanged: () => setLastMove(null),
  });
  const stage = useRef<HTMLDivElement>(null);
  const focusMap = () => stage.current?.querySelector('canvas')?.focus();
  const whole = viewer === GM_VIEWER;
  const gm = useGmTools({
    board,
    campaignId,
    unit,
    combat,
    turnActs,
    view,
    scene,
    role,
    userId,
    seats,
    seen,
    screen,
    control,
    whole,
    lastMove,
    forgetMove: () => setLastMove(null),
    focusMap,
    onSheet: (token) => onSheet?.(token),
  });
  const status = useTransient(control.message, control.messageSeq, STATUS_MS);
  const menuStep = gm.menu.open?.step;
  const menuNotice =
    gm.menu.open && typeof menuStep === 'object' && 'leave' in menuStep
      ? leaveNotice(gm.menu.open.token)
      : null;
  const marks = useMemo(() => hpMarks(view.tokens, whole), [view.tokens, whole]);
  const drawnMarks = useHeldHitPoints(marks, blows);
  const bars = useMemo(
    () => barMarks(view.tokens, barColors, new Set(marks.map(({ id }) => id))),
    [view.tokens, barColors, marks],
  );
  const conditions = useMemo(() => conditionMarks(view.tokens), [view.tokens]);
  const inTurn = useMemo(() => {
    const ids = inTurnIds(combat);
    return view.tokens.filter((token) => ids.includes(token.id));
  }, [view.tokens, combat]);
  const summaryId = `board-summary-${board.id}`;
  const panelId = `board-pieces-${board.id}`;
  const helpId = `board-help-${board.id}`;

  const { map, mine } = scene;
  const bubbles = useSpeechBubbles(campaignId, map.tokens);
  const speakers = useMemo(
    () => createSpeakers({ seats: tableSeats, tokens: view.tokens, viewerId: userId }),
    [tableSeats, view.tokens, userId],
  );
  const reportTokens = useRef(onTokens);
  reportTokens.current = onTokens;
  useEffect(() => reportTokens.current?.(view.tokens), [view.tokens]);
  const reportFeet = useRef(onCellFeet);
  reportFeet.current = onCellFeet;
  useEffect(() => reportFeet.current?.(map.cellFeet), [map.cellFeet]);
  const reportSelected = useRef(onSelected);
  reportSelected.current = onSelected;
  const reportViewer = useRef(onLookingFrom);
  reportViewer.current = onLookingFrom;
  useEffect(() => reportViewer.current?.(viewer), [viewer]);
  const selectedId = control.selected?.id ?? null;
  useEffect(() => reportSelected.current?.(selectedId), [selectedId]);
  const { secretDoor } = control;
  const secrets = useSecrets(board.id, viewer, view.version, view.tokens, map.width, unit);
  const secretsId = `board-secrets-${board.id}`;
  const search = useSearch(board.id);
  const searcher = control.selected ?? mine;
  const mayLook =
    searcher !== null && (gm.isGm || (searcher.ownerId === userId && searcher.copyOf === null));
  const zoomTo = (next: View) => setSeen(keepInReach(next, map, screen));
  const [toolsAsked, setToolsAsked] = useState(false);
  const toolsId = `board-tools-${board.id}`;
  const toolsOpen =
    gm.isGm &&
    mapToolsShown(toolsAsked, [
      gm.group.choosing,
      gm.group.pasting !== null,
      gm.fog.on,
      gm.edges.on,
      secrets.panelOpen,
    ]);
  const castLabel = gm.isGm ? castOffer(gm.pending) : null;
  const sideOpen = gm.isGm && (panelOpen || secrets.panelOpen);
  return (
    <div class="table-board">
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {picture.status === 'failed' ? (
        <p class="form-note" role="status">
          {picture.message}{' '}
          <button type="button" class="button button-quiet" onClick={() => setAttempt(attempt + 1)}>
            Reintentar con el fondo
          </button>
        </p>
      ) : null}
      <div class="table-board-layout">
        <div class="table-board-body" data-side={sideOpen}>
          {sideOpen ? (
            <div class="table-board-side">
              {gm.isGm && panelOpen ? (
                <PiecesPanel
                  id={panelId}
                  pending={gm.pending}
                  onPlace={(piece) => {
                    gm.beginPlacing(piece);
                    if (!opensWide()) setPanelOpen(false);
                  }}
                  onDragStart={gm.dragging.start}
                  onDragEnd={gm.dragging.end}
                  onClose={() => setPanelOpen(false)}
                />
              ) : null}
              {gm.isGm && secrets.panelOpen ? (
                <SecretsPanel
                  id={secretsId}
                  rows={secrets.rows}
                  numbers={secrets.numbers}
                  viewerLabel={
                    (options.find(({ value }) => value === viewer) as ViewpointOption).label
                  }
                  chosen={secrets.chosenId}
                  onChoose={(row) => {
                    secrets.choose(secrets.chosenId === row.id ? null : row.id);
                    zoomTo(centerOn(seen, { ...anchorOf(row.cells, map.width), size: 1 }, screen));
                  }}
                  busy={secrets.busy}
                  problem={secrets.problem}
                  onAct={(row, action) => secrets.act(row.id, action)}
                  onReveal={(row) => gm.show(row.reveal as string)}
                  onClose={secrets.togglePanel}
                />
              ) : null}
            </div>
          ) : null}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping a piece is a shortcut for the pointer; the panel places it from the keyboard */}
          <div
            class="table-board-stage"
            ref={stage}
            aria-busy={view.viewer !== viewer ? 'true' : undefined}
            onDragOver={(event) =>
              gm.dragging.over(event, event.currentTarget.getBoundingClientRect())
            }
            onDrop={(event) => gm.dragging.drop(event, event.currentTarget.getBoundingClientRect())}
            onContextMenu={(event) =>
              gm.menu.onContextMenu(event, event.currentTarget.getBoundingClientRect())
            }
            onPointerMove={(event) =>
              gm.fog.hover(event, event.currentTarget.getBoundingClientRect())
            }
            onPointerLeave={gm.fog.leave}
          >
            <MapCanvas
              viewOnly
              map={map}
              background={picture.status === 'ready' ? picture.image : null}
              portraits={portraits}
              fog={scene.fog}
              tool={gm.edges.on ? gm.edges.tool : 'select'}
              run={gm.edges.run}
              cursor={gm.edges.cursor}
              view={seen}
              onView={setSeen}
              onScreen={setScreen}
              fitInset={fitInset}
              startView={(size, before) => (isNarrow() ? startView(map, mine, size, before) : null)}
              label={`Tablero ${board.name}, ${map.width} por ${map.height} casillas`}
              describedBy={`${summaryId} ${helpId}`}
              pieces={gm.pieces}
              takesArrows={
                control.selected !== null ||
                gm.placing !== null ||
                gm.group.pasting !== null ||
                gm.fog.on ||
                gm.edges.on ||
                gm.route.marking !== null ||
                gm.area.choosing !== null
              }
              onKeyDown={(event) => gm.onKeyDown(event) || control.onKeyDown(event)}
            />
            <PieceOverlay
              view={seen}
              screen={screen}
              unit={unit}
              mapWidth={map.width}
              selected={control.selected}
              inTurn={inTurn}
              doors={control.doors}
              carry={control.carry}
              sent={control.sent}
              placing={gm.placing ?? gm.preview}
              scripted={gm.isGm ? view.tokens.filter((token) => token.ambientScript !== null) : []}
              secrets={scene.secrets}
              chosen={gm.group.chosen}
              marquee={gm.group.marquee}
              landing={gm.group.landing}
              fog={gm.fog}
              route={
                gm.route.marking
                  ? {
                      points: gm.route.marking.points,
                      at: gm.route.marking.at,
                      size: gm.route.marking.token.size,
                    }
                  : null
              }
              area={
                gm.area.choosing
                  ? {
                      cells: gm.area.choosing.cells,
                      at: gm.area.choosing.at,
                      origin:
                        gm.area.choosing.aimed && gm.area.choosing.stage === 'aim'
                          ? gm.area.choosing.origin
                          : null,
                    }
                  : null
              }
              hp={drawnMarks}
              bars={bars}
              conditions={conditions}
            />
            <SecretOverlay view={seen} marks={secrets.marks} focus={secrets.focus} />
            <SpeechBubbles bubbles={bubbles} speakers={speakers} view={seen} screen={screen} />
            {overlay?.(
              view.tokens,
              {
                view: seen,
                tokens: map.tokens,
                fog: scene.fog,
                whole: view.viewer === GM_VIEWER,
                bounds: { width: map.width, height: map.height },
              },
              portraits,
            )}
            <div class="table-board-bar">
              {gm.isGm ? (
                <div class="table-board-start">
                  {castLabel ? (
                    <button
                      type="button"
                      class="button table-board-cast"
                      aria-controls={panelId}
                      onClick={() => setPanelOpen(true)}
                    >
                      {castLabel}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    class="icon-button with-text"
                    aria-expanded={panelOpen}
                    aria-controls={panelId}
                    onClick={() => setPanelOpen(!panelOpen)}
                  >
                    <EditorIcon name="pieces" />
                    Fichas
                  </button>
                  <button
                    type="button"
                    class="icon-button with-text"
                    aria-expanded={toolsOpen}
                    aria-controls={toolsId}
                    onClick={() => setToolsAsked(!toolsOpen)}
                  >
                    <EditorIcon name="wall" />
                    {MAP_TOOLS_LABEL}
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Mover el ambiente"
                    aria-disabled={gm.ambient.still ? 'true' : undefined}
                    data-tip={gm.ambient.still ? AMBIENT_COMBAT_TIP : AMBIENT_TIP}
                    onClick={gm.ambient.walk}
                  >
                    <EditorIcon name="walk" />
                  </button>
                  <label class="table-board-eye">
                    <EditorIcon name="eye" size={20} />
                    <span class="table-board-eye-initial" aria-hidden="true">
                      {viewpointInitial(options, viewer)}
                    </span>
                    <span class="visually-hidden">Ver como</span>
                    <select
                      class="control"
                      value={viewer}
                      onChange={(event) => onViewer(event.currentTarget.value)}
                    >
                      {options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}
              {toolsOpen ? (
                <fieldset class="table-board-group" id={toolsId}>
                  <legend class="visually-hidden">{MAP_TOOLS_LABEL}</legend>
                  <button
                    type="button"
                    class="icon-button with-text"
                    aria-expanded={secrets.panelOpen}
                    aria-controls={secretsId}
                    onClick={secrets.togglePanel}
                  >
                    <EditorIcon name="secrets" />
                    Secretos
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Elegir fichas"
                    aria-pressed={gm.group.choosing}
                    data-tip="Elegir fichas · Mayús y clic"
                    onClick={gm.group.toggleChoosing}
                  >
                    <EditorIcon name="choose" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Copiar las fichas elegidas"
                    aria-disabled={gm.group.chosenCount === 0 ? 'true' : undefined}
                    data-tip="Copiar · Ctrl+C"
                    onClick={gm.group.copy}
                  >
                    <EditorIcon name="copy" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Cortar las fichas elegidas"
                    aria-disabled={gm.group.chosenCount === 0 ? 'true' : undefined}
                    data-tip="Cortar · Ctrl+X"
                    onClick={gm.group.cut}
                  >
                    <EditorIcon name="cut" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Pegar las fichas"
                    aria-disabled={gm.group.clipboard ? undefined : 'true'}
                    data-tip="Pegar · Ctrl+V"
                    onClick={gm.group.startPasting}
                  >
                    <EditorIcon name="paste" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Niebla"
                    aria-pressed={gm.fog.on}
                    aria-disabled={gm.fog.hasFog ? undefined : 'true'}
                    data-tip={gm.fog.hasFog ? 'Niebla · pincel' : 'Este tablero no tiene niebla'}
                    onClick={gm.fog.toggle}
                  >
                    <EditorIcon name="fog" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Editar paredes"
                    aria-pressed={gm.edges.on}
                    aria-disabled={whole ? undefined : 'true'}
                    data-tip={whole ? 'Editar paredes' : 'Para editar paredes, mira como máster'}
                    onClick={gm.edges.toggle}
                  >
                    <EditorIcon name="wall" />
                  </button>
                </fieldset>
              ) : null}
              <fieldset class="table-board-tools">
                <legend class="visually-hidden">Vista del tablero</legend>
                <button
                  type="button"
                  class="icon-button zoom-step"
                  aria-label="Alejar"
                  aria-disabled={seen.cellPx <= MIN_CELL_PX ? 'true' : undefined}
                  data-tip="Alejar · −"
                  onClick={() => seen.cellPx > MIN_CELL_PX && zoomTo(stepZoom(seen, -1, screen))}
                >
                  <EditorIcon name="zoomOut" />
                </button>
                <output class="zoom-readout" aria-label="Zoom">
                  {zoomPercent(seen.cellPx)} %
                </output>
                <button
                  type="button"
                  class="icon-button zoom-step"
                  aria-label="Acercar"
                  aria-disabled={seen.cellPx >= MAX_CELL_PX ? 'true' : undefined}
                  data-tip="Acercar · +"
                  onClick={() => seen.cellPx < MAX_CELL_PX && zoomTo(stepZoom(seen, 1, screen))}
                >
                  <EditorIcon name="zoomIn" />
                </button>
                <button
                  type="button"
                  class="icon-button with-text"
                  aria-label="Ver todo el tablero"
                  data-tip="Ver todo el tablero · 0"
                  onClick={() => zoomTo(fitView(map, screen, NO_INSET))}
                >
                  <EditorIcon name="fit" />
                  <span aria-hidden="true">Ver todo</span>
                </button>
                <button
                  type="button"
                  class="icon-button with-text"
                  aria-label={mayLook ? `Buscar con ${searcher.label}` : 'Buscar'}
                  aria-disabled={mayLook && !search.busy ? undefined : 'true'}
                  data-tip={mayLook ? `Buscar con ${searcher.label}` : searchWhy(gm.isGm)}
                  onClick={() => mayLook && search.search(searcher)}
                >
                  <EditorIcon name="search" />
                  <span aria-hidden="true">Buscar</span>
                </button>
                {gm.isGm ? (
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Movimiento libre"
                    aria-pressed={freeMove}
                    data-tip={freeMove ? FREE_MOVE_ON_TIP : FREE_MOVE_OFF_TIP}
                    onClick={() => setFreeMove(!freeMove)}
                  >
                    <EditorIcon name="free" />
                  </button>
                ) : null}
                {gm.isGm ? (
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Deshacer el último movimiento"
                    aria-disabled={lastMove ? undefined : 'true'}
                    data-tip="Deshacer el último movimiento"
                    onClick={gm.undo}
                  >
                    <EditorIcon name="undo" />
                  </button>
                ) : null}
                {mine ? (
                  <button
                    type="button"
                    class="icon-button with-text"
                    aria-label="Centrar en mi ficha"
                    data-tip="Centrar en mi ficha"
                    onClick={() => zoomTo(centerOn(seen, mine, screen))}
                  >
                    <EditorIcon name="center" />
                    <span aria-hidden="true">Centrar</span>
                  </button>
                ) : null}
              </fieldset>
            </div>
            {gm.menu.open ? (
              <TokenMenu
                label={gm.menu.open.token.label}
                at={menuAt(
                  seen,
                  screen,
                  gm.menu.open.token,
                  gm.menu.open.acts
                    ? ACTS_ITEMS
                    : gm.menu.open.step === 'rename'
                      ? 3
                      : asksCover(gm.menu.open.step)
                        ? DISGUISE_ITEMS
                        : gm.menu.open.conditionsForm
                          ? 19
                          : gm.menu.open.barForm
                            ? 12 + (gm.menu.open.barForm.error ? 1 : 0)
                            : gm.menu.open.borderForm
                              ? 6
                              : gm.menu.open.amountForm
                                ? 4 + (gm.menu.open.amountForm.error ? 1 : 0)
                                : gm.menu.open.entries.length + (menuNotice ? 2 : 0),
                )}
                step={gm.menu.open.step}
                acts={gm.menu.open.acts}
                entries={gm.menu.open.entries}
                notice={menuNotice}
                amountForm={gm.menu.open.amountForm}
                barForm={gm.menu.open.barForm}
                borderForm={gm.menu.open.borderForm}
                conditionsForm={gm.menu.open.conditionsForm}
                onChoose={gm.menu.open.choose}
                onRename={gm.menu.open.rename}
                cover={gm.menu.open.token.cover}
                onDisguise={gm.menu.open.disguise}
                onAmount={gm.menu.open.amount}
                onBar={gm.menu.open.bar}
                onBorder={gm.menu.open.border}
                onConditions={gm.menu.open.conditions}
                onBack={gm.menu.back}
                onDismiss={gm.menu.dismiss}
              />
            ) : null}
            {secretDoor ? (
              <SecretDoorMenu
                at={secretMenuAt(seen, screen, map.width, secretDoor)}
                onChoose={(open) => {
                  control.reveal(secretDoor, open);
                  focusMap();
                }}
                onDismiss={() => {
                  control.dismissSecretDoor();
                  focusMap();
                }}
              />
            ) : null}
            {gm.placing ? (
              <fieldset class="table-placing-bar">
                <legend class="visually-hidden">{`Colocar la ficha «${gm.placing.piece.label}»`}</legend>
                <button type="button" class="button" onClick={gm.confirmPlacing}>
                  Colocar aquí
                </button>
                <button type="button" class="button button-quiet" onClick={gm.cancelPlacing}>
                  Cancelar
                </button>
              </fieldset>
            ) : null}
            {gm.fog.on ? (
              <FogPanel
                mode={gm.fog.mode}
                size={gm.fog.size}
                marked={gm.fog.marked.length}
                onMode={gm.fog.setMode}
                onSize={gm.fog.setSize}
                onApply={gm.fog.apply}
                onClose={gm.fog.toggle}
              />
            ) : null}
            {gm.edges.on ? (
              <EdgesPanel
                tool={gm.edges.tool}
                doorState={gm.edges.doorState}
                marked={gm.edges.run.length}
                canUndo={gm.edges.canUndo}
                onTool={gm.edges.choose}
                onDoorState={gm.edges.setDoorState}
                onApply={gm.edges.apply}
                onUndo={gm.edges.undo}
                onSaveOriginal={gm.edges.saveOriginal}
                onClose={gm.edges.toggle}
              />
            ) : null}
            {gm.group.pasting ? (
              <fieldset class="table-placing-bar">
                <legend class="visually-hidden">Pegar las fichas</legend>
                <button type="button" class="button" onClick={gm.group.confirmPasting}>
                  Pegar aquí
                </button>
                <button type="button" class="button button-quiet" onClick={gm.group.cancelPasting}>
                  Cancelar
                </button>
              </fieldset>
            ) : null}
            {gm.isGm && freeMove ? (
              <p class="table-board-free" role="status">
                {FREE_MOVE_NOTE}
              </p>
            ) : null}
            <div class="table-board-foot">
              {gm.route.marking ? (
                <RouteBar
                  label={gm.route.marking.token.label}
                  count={gm.route.marking.points.length}
                  onDone={gm.route.marking.save}
                  onUndo={gm.route.marking.removeLast}
                  onClear={gm.route.marking.clear}
                  onCancel={gm.route.marking.cancel}
                />
              ) : null}
              {gm.area.choosing ? (
                <AreaBar
                  label={gm.area.choosing.label}
                  stage={gm.area.choosing.stage}
                  aimed={gm.area.choosing.aimed}
                  covered={gm.area.choosing.cells.length}
                  onConfirm={gm.area.choosing.confirm}
                  onChangeOrigin={gm.area.choosing.changeOrigin}
                  onCancel={gm.area.choosing.cancel}
                />
              ) : null}
              <p class="table-board-status" role="status">
                {status || search.said}
              </p>
            </div>
            <p class="table-board-status table-board-found" role="status">
              {secrets.notice}
            </p>
            <Minimap map={map} view={seen} screen={screen} onView={setSeen} fog={scene.fog} />
          </div>
        </div>
      </div>
      <p id={summaryId} class="visually-hidden">
        {[
          scene.summary,
          hpSummary(marks),
          barsSummary(bars, view.tokens),
          conditionsSummary(conditions),
          secrets.summary,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
      <p id={helpId} class="visually-hidden">
        {role === 'gm' ? GM_KEYBOARD_HELP : KEYBOARD_HELP}
      </p>
    </div>
  );
}
