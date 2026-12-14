import { useMemo, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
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
import { EditorIcon } from '../maps/icons';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import { Minimap } from '../maps/Minimap';
import { useBackgroundImage } from '../maps/useBackgroundImage';
import '../maps/maps.css';
import './tableBoard.css';
import { useBoardView } from './useBoardView';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';

/** How often the table asks the server again while the page is on screen. */
export const REFRESH_MS = 5000;

const NO_SCREEN: Size = { width: 0, height: 0 };
const fitInset = () => NO_INSET;

type Props = { board: BoardSummary; userId: string };

/** One board of the table, as the person is shown it: loaded from the server, refreshed, and only looked at. */
export function BoardStage({ board, userId }: Props) {
  const { view, error, reload } = useBoardView(board.id);
  useRefreshWhileVisible(reload, REFRESH_MS);
  const [attempt, setAttempt] = useState(0);
  const [seen, setSeen] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>(NO_SCREEN);
  const picture = useBackgroundImage(view?.map.background?.assetId ?? null, attempt);
  const scene = useMemo(
    () => (view ? buildScene(view, board.name, userId) : null),
    [view, board.name, userId],
  );
  const summaryId = `board-summary-${board.id}`;

  if (!scene) {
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
          describedBy={summaryId}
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
        <Minimap map={map} view={seen} screen={screen} onView={setSeen} fog={scene.fog} />
      </div>
      <p id={summaryId} class="visually-hidden">
        {scene.summary}
      </p>
    </div>
  );
}
