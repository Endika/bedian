import { useMemo, useState } from 'preact/hooks';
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
import { buildScene } from '../../application/board/table/boardScene';
import { centerOn } from '../../application/board/table/centerView';
import { KEYBOARD_HELP } from '../../application/board/table/tableMessages';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { EditorIcon } from '../maps/icons';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import { Minimap } from '../maps/Minimap';
import { useBackgroundImage } from '../maps/useBackgroundImage';
import '../maps/maps.css';
import './tableBoard.css';
import { PieceOverlay } from './PieceOverlay';
import { useBoardView } from './useBoardView';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';
import { useTableControl } from './useTableControl';

/** How often the table asks the server again while the page is on screen. */
export const REFRESH_MS = 5000;

const NO_SCREEN: Size = { width: 0, height: 0 };
const fitInset = () => NO_INSET;

type Props = { board: BoardSummary; userId: string; role: CampaignRole | null };

/** One board of the table, as the person is shown it: loaded from the server, refreshed, and worked with their own pieces. */
export function BoardStage({ board, userId, role }: Props) {
  const { view, error, reload } = useBoardView(board.id);
  useRefreshWhileVisible(reload, REFRESH_MS);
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
      userId={userId}
      role={role}
      view={view}
      error={error}
      reload={reload}
    />
  );
}

type LoadedProps = Props & { view: ViewAnswer; error: string | null; reload(): Promise<void> };

function LoadedStage({ board, userId, role, view, error, reload }: LoadedProps) {
  const [attempt, setAttempt] = useState(0);
  const [seen, setSeen] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>(NO_SCREEN);
  const picture = useBackgroundImage(view.map.background?.assetId ?? null, attempt);
  const scene = useMemo(() => buildScene(view, board.name, userId), [view, board.name, userId]);
  const control = useTableControl({
    board,
    view,
    scene,
    userId,
    role,
    cellPx: seen.cellPx,
    reload,
  });
  const summaryId = `board-summary-${board.id}`;
  const helpId = `board-help-${board.id}`;

  const { map, mine } = scene;
  const zoomTo = (next: View) => setSeen(keepInReach(next, map, screen));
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
      <div class="table-board-stage">
        <MapCanvas
          viewOnly
          map={map}
          background={picture.status === 'ready' ? picture.image : null}
          fog={scene.fog}
          view={seen}
          onView={setSeen}
          onScreen={setScreen}
          fitInset={fitInset}
          label={`Tablero ${board.name}, ${map.width} por ${map.height} casillas`}
          describedBy={`${summaryId} ${helpId}`}
          pieces={control.pieces}
          takesArrows={control.selected !== null}
          onKeyDown={control.onKeyDown}
        />
        <PieceOverlay
          view={seen}
          screen={screen}
          mapWidth={map.width}
          selected={control.selected}
          doors={control.doors}
          carry={control.carry}
          sent={control.sent}
        />
        <fieldset class="table-board-tools">
          <legend class="visually-hidden">Vista del tablero</legend>
          <button
            type="button"
            class="icon-button"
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
            class="icon-button"
            aria-label="Acercar"
            aria-disabled={seen.cellPx >= MAX_CELL_PX ? 'true' : undefined}
            data-tip="Acercar · +"
            onClick={() => seen.cellPx < MAX_CELL_PX && zoomTo(stepZoom(seen, 1, screen))}
          >
            <EditorIcon name="zoomIn" />
          </button>
          <button
            type="button"
            class="icon-button"
            aria-label="Ver todo el tablero"
            data-tip="Ver todo el tablero · 0"
            onClick={() => zoomTo(fitView(map, screen, NO_INSET))}
          >
            <EditorIcon name="fit" />
          </button>
          {mine ? (
            <button
              type="button"
              class="icon-button"
              aria-label="Centrar en mi ficha"
              data-tip="Centrar en mi ficha"
              onClick={() => zoomTo(centerOn(seen, mine, screen))}
            >
              <EditorIcon name="center" />
            </button>
          ) : null}
        </fieldset>
        <p class="table-board-status" role="status">
          {control.message}
        </p>
        <Minimap map={map} view={seen} screen={screen} onView={setSeen} fog={scene.fog} />
      </div>
      <p id={summaryId} class="visually-hidden">
        {scene.summary}
      </p>
      <p id={helpId} class="visually-hidden">
        {KEYBOARD_HELP}
      </p>
    </div>
  );
}
