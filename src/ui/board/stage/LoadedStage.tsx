import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { faceKey, shownFaceKey } from '../../../application/assets/portraitFace';
import type { BoardSummary, ViewAnswer } from '../../../application/board/BoardGateway';
import {
  keepInReach,
  NO_INSET,
  type Size,
  type View,
} from '../../../application/board/editor/viewport';
import { anchorOf } from '../../../application/board/secrets/zoneCells';
import { buildScene } from '../../../application/board/table/boardScene';
import { bringIntoView, centerOn, startView } from '../../../application/board/table/centerView';
import {
  FREE_MOVE_NOTE,
  GM_KEYBOARD_HELP,
  KEYBOARD_HELP,
} from '../../../application/board/table/tableMessages';
import type { LastMove } from '../../../application/board/table/undo';
import { GM_VIEWER, viewpointOptions } from '../../../application/board/table/viewpoints';
import type { CampaignRole } from '../../../application/campaign/CampaignAccess';
import type { Seat } from '../../../application/campaign/CampaignSeats';
import type { CombatView } from '../../../application/combat/CombatGateway';
import { createSpeakers } from '../../../application/table/speakers';
import type { BoardToken } from '../../../domain/board/BoardToken';
import type { BarColors } from '../../../domain/campaign/barColors';
import type { DistanceUnit } from '../../../domain/campaign/distanceUnit';
import type { TurnActs } from '../../combat/useCombat';
import { FIRST_VIEW, MapCanvas } from '../../maps/MapCanvas';
import { Minimap } from '../../maps/Minimap';
import { useBackgroundImage } from '../../maps/useBackgroundImage';
import type { BoardOverlay } from '../boardFrame';
import { isNarrow } from '../opensWide';
import { PieceOverlay } from '../pieces/PieceOverlay';
import { SecretOverlay } from '../SecretOverlay';
import { SpeechBubbles } from '../SpeechBubbles';
import { useBoardTown } from '../useBoardTown';
import { useGmTools } from '../useGmTools';
import type { Blows } from '../useHeldHitPoints';
import { usePortraits } from '../usePortraits';
import { useReport, useShown } from '../useReport';
import { useSearch } from '../useSearch';
import { useSecrets } from '../useSecrets';
import { useSpeechBubbles } from '../useSpeechBubbles';
import { type Aim, useTableControl } from '../useTableControl';
import { useTransient } from '../useTransient';
import { BoardToolbar } from './BoardToolbar';
import { StageMenus } from './StageMenus';
import { StageSide } from './StageSide';
import { MarkingBars, ToolPanels } from './ToolBars';
import { useBoardMarks } from './useBoardMarks';

/** How long what the table says stays on screen; the screen reader has it already by then. */
const STATUS_MS = 5000;

const NO_SCREEN: Size = { width: 0, height: 0 };
const NO_SEATS: readonly Seat[] = [];
const fitInset = () => NO_INSET;

export type StageProps = {
  board: BoardSummary;
  campaignId: string;
  userId: string;
  role: CampaignRole | null;
  /** What distances are shown in at this table. */
  unit: DistanceUnit;
  /** The colours of the three bars of a token at this table. */
  /** Who directs the table, once known. */
  gmId: string | null;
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
  /** Whether the panel of pieces is open: the table keeps it from one board to the next. */
  piecesOpen: boolean;
  onPiecesOpen(open: boolean): void;
};

type Props = StageProps & {
  view: ViewAnswer;
  seats: readonly Seat[];
  viewer: string;
  onViewer(viewer: string): void;
  error: string | null;
  reload(): Promise<void>;
};

/** A board once it has been read: the map with everything on it, and what is done from it. */
export function LoadedStage({
  board,
  campaignId,
  userId,
  role,
  unit,
  gmId,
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
  piecesOpen,
  onPiecesOpen,
  seats,
  viewer,
  onViewer,
  view: given,
  error,
  reload,
}: Props) {
  const { view, saying } = useBoardTown(board.id, given, combat !== null);
  const [attempt, setAttempt] = useState(0);
  const [seen, setSeen] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>(NO_SCREEN);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [freeMove, setFreeMove] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const whole = viewer === GM_VIEWER;
  const scene = useMemo(() => buildScene(view, board.name, userId), [view, board.name, userId]);
  const { map, mine } = scene;
  const picture = useBackgroundImage(view.map.background?.assetId ?? null, attempt);
  const portraits = usePortraits(
    view.tokens.flatMap((token) => [faceKey(token), shownFaceKey(token)]),
  );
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
  const focusMap = () => stage.current?.querySelector('canvas')?.focus();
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
  const marks = useBoardMarks({ view, viewer, barColors, combat, blows });
  const acting = marks.inTurn[0];
  const actingAt = acting && `${acting.id}:${acting.x}:${acting.y}`;
  const onScreen = screen.width > 0;
  // Only a new turn or a step of who acts moves the map, never the person looking around
  useEffect(() => {
    if (acting) setSeen((now) => bringIntoView(now, acting, map, screen) ?? now);
  }, [actingAt, onScreen]);
  const secrets = useSecrets(board.id, viewer, view.version, view.tokens, map.width, unit);
  const search = useSearch(board.id);
  const status = useTransient(control.message, control.messageSeq, STATUS_MS);
  const bubbles = useSpeechBubbles(campaignId, map.tokens, saying);
  const speakers = useMemo(
    () => createSpeakers({ seats: tableSeats, tokens: view.tokens, viewerId: userId, gmId }),
    [tableSeats, view.tokens, userId, gmId],
  );

  useShown(onShown);
  useReport(view.tokens, onTokens);
  useReport(map.cellFeet, onCellFeet);
  useReport(viewer, onLookingFrom);
  useReport(control.selected?.id ?? null, onSelected);

  const looker = control.selected ?? mine;
  const mayLook =
    looker !== null && (gm.isGm || (looker.ownerId === userId && looker.copyOf === null));
  const options = viewpointOptions(seats);
  const lookAt = (next: View) => setSeen(keepInReach(next, map, screen));
  const pieces = { id: `board-pieces-${board.id}`, open: piecesOpen, set: onPiecesOpen };
  const secretsId = `board-secrets-${board.id}`;
  const summaryId = `board-summary-${board.id}`;
  const helpId = `board-help-${board.id}`;
  const sideOpen = gm.isGm && (piecesOpen || secrets.panelOpen);
  const { marking } = gm.route;
  const { choosing } = gm.area;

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
            <StageSide
              campaignId={campaignId}
              tokens={view.tokens}
              gm={gm}
              pieces={pieces}
              secrets={secrets}
              secretsId={secretsId}
              options={options}
              viewer={viewer}
              onLookAt={(cells) =>
                lookAt(centerOn(seen, { ...anchorOf(cells, map.width), size: 1 }, screen))
              }
            />
          ) : null}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping a piece is a shortcut for the pointer; the panel places it from the keyboard */}
          <div
            class="table-board-stage"
            ref={stage}
            aria-busy={view.viewer !== viewer ? 'true' : undefined}
            onDragOver={(event) =>
              gm.placing.dragging.over(event, event.currentTarget.getBoundingClientRect())
            }
            onDrop={(event) =>
              gm.placing.dragging.drop(event, event.currentTarget.getBoundingClientRect())
            }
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
              startView={(size, before) =>
                mine || isNarrow() ? startView(map, mine, size, before) : null
              }
              label={`Tablero ${board.name}, ${map.width} por ${map.height} casillas`}
              describedBy={`${summaryId} ${helpId}`}
              pieces={gm.pieces}
              takesArrows={control.selected !== null || gm.takesArrows}
              onKeyDown={(event) => gm.onKeyDown(event) || control.onKeyDown(event)}
            />
            <PieceOverlay
              view={seen}
              screen={screen}
              unit={unit}
              mapWidth={map.width}
              selected={control.selected}
              inTurn={marks.inTurn}
              doors={control.doors}
              carry={control.carry}
              sent={control.sent}
              placing={gm.placing.piece ?? gm.placing.preview}
              scripted={gm.isGm ? view.tokens.filter((token) => token.ambientScript !== null) : []}
              secrets={scene.secrets}
              chosen={gm.group.chosen}
              marquee={gm.group.marquee}
              landing={gm.group.landing}
              fog={gm.fog}
              route={
                marking && { points: marking.points, at: marking.at, size: marking.token.size }
              }
              area={
                choosing && {
                  cells: choosing.cells,
                  at: choosing.at,
                  origin: choosing.aimed && choosing.stage === 'aim' ? choosing.origin : null,
                }
              }
              hp={marks.hp}
              bars={marks.bars}
              conditions={marks.conditions}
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
            <BoardToolbar
              gm={gm}
              scene={scene}
              pieces={pieces}
              toolsId={`board-tools-${board.id}`}
              secrets={secrets}
              secretsId={secretsId}
              whole={whole}
              options={options}
              viewer={viewer}
              onViewer={onViewer}
              seen={seen}
              screen={screen}
              onView={lookAt}
              search={search}
              searcher={mayLook ? looker : null}
              freeMove={freeMove}
              onFreeMove={setFreeMove}
              mayUndo={lastMove !== null}
            />
            <StageMenus
              gm={gm}
              control={control}
              mapWidth={map.width}
              seen={seen}
              screen={screen}
              focusMap={focusMap}
            />
            <ToolPanels gm={gm} />
            {gm.isGm && freeMove ? (
              <p class="table-board-free" role="status">
                {FREE_MOVE_NOTE}
              </p>
            ) : null}
            <div class="table-board-foot">
              <MarkingBars gm={gm} />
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
        {[scene.summary, ...marks.summary, secrets.summary].filter(Boolean).join(' ')}
      </p>
      <p id={helpId} class="visually-hidden">
        {role === 'gm' ? GM_KEYBOARD_HELP : KEYBOARD_HELP}
      </p>
    </div>
  );
}
