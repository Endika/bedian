import type { BoardSummary } from '../../../application/board/BoardGateway';
import type { MapSummary } from '../../../application/board/MapRepository';
import { MapThumbnail } from '../../maps/MapThumbnail';

type Props = {
  boards: readonly BoardSummary[];
  /** The maps the person owns, to show the picture of the one a board was made from. */
  maps: readonly MapSummary[];
  busy: boolean;
  /** The board being brought to now, if any. */
  doing: string | null;
  onBring(boardId: string): void;
};

export const improvisedButtonId = (boardId: string): string => `play-improvised-${boardId}`;

/** The boards of the campaign that are no scene of the dossier: made up at the table, and just as ready to take the group to. */
export function ImprovisedBoards({ boards, maps, busy, doing, onBring }: Props) {
  if (boards.length === 0) return null;
  return (
    <section aria-labelledby="play-improvised-title">
      <h2 id="play-improvised-title">Escenas improvisadas</h2>
      <ul class="play-cards play-improvised-cards">
        {boards.map((board) => {
          const map = maps.find((candidate) => candidate.id === board.sourceMapId);
          return (
            <li key={board.id} class="play-card" data-current={board.active ? 'true' : undefined}>
              <h3 class="play-card-title">{board.name}</h3>
              {board.active ? <p class="play-card-here">La mesa juega aquí</p> : null}
              {map ? <MapThumbnail mapId={map.id} name={map.name} /> : null}
              <div class="dossier-actions">
                <button
                  id={improvisedButtonId(board.id)}
                  class="button"
                  type="button"
                  disabled={busy}
                  onClick={() => onBring(board.id)}
                >
                  {doing === board.id ? 'Llevando…' : 'Llevar al grupo aquí'}
                  <span class="visually-hidden"> a {board.name}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
