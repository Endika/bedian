import { useState } from 'preact/hooks';
import { activeViewer } from '../../application/board/table/viewpoints';
import { askEvery, movesBoard } from '../../application/table/noticeRules';
import { LoadedStage, type StageProps } from './stage/LoadedStage';
import { useBoardView } from './useBoardView';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';
import { useSeats } from './useSeats';
import '../maps/maps.css';
import './tableBoard.css';

/** How often the table asks the server again while the page is on screen. */
export const REFRESH_MS = 5000;

type Props = StageProps & {
  /** Where the game master looks from until they choose; the table decides it, as a solo game opens as the party. */
  opening: string;
};

/** One board of the table, as the person is shown it: loaded from the server, refreshed, and worked with their own pieces. */
export function BoardStage({ opening, ...stage }: Props) {
  const { board, campaignId, role } = stage;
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
  if (view) {
    return (
      <LoadedStage
        {...stage}
        seats={seats}
        viewer={viewer}
        onViewer={setChosen}
        view={view}
        error={error}
        reload={reload}
      />
    );
  }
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
