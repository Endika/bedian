import { useCallback, useEffect, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import {
  chooseBoard,
  readRememberedBoard,
  rememberBoard,
} from '../../application/board/table/boardChoice';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { useServices } from '../services/ServicesProvider';
import { BoardStage, REFRESH_MS } from './BoardStage';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';

export const GM_EMPTY_LEAD = 'Lleva un mapa a la mesa desde tu biblioteca';
export const PLAYER_EMPTY = 'El máster aún no ha puesto ningún mapa en la mesa.';

type Props = {
  campaignId: string;
  /** What the person is at this table, once known: the empty table says something different to each. */
  role: CampaignRole | null;
  userId: string;
};

/** The boards of a table: which one is open, remembered for next time, and what to show when there is none. */
export function TableBoard({ campaignId, role, userId }: Props) {
  const { board } = useServices();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState(() => readRememberedBoard(browserStorage(), campaignId));

  const load = useCallback(async () => {
    const reply = await board.listBoards(campaignId);
    if (reply.ok) {
      setBoards(reply.value);
      setError(null);
    } else {
      setError(boardFailureMessage(reply));
    }
  }, [board, campaignId]);

  useEffect(() => {
    load();
  }, [load]);
  useRefreshWhileVisible(load, REFRESH_MS);

  if (boards === null) {
    return error ? (
      <div class="panel" role="alert">
        <p>{error}</p>
        <button type="button" class="cta" onClick={load}>
          Reintentar
        </button>
      </div>
    ) : (
      <p class="panel" role="status">
        Buscando los tableros de la mesa…
      </p>
    );
  }

  const activeId = chooseBoard(boards, picked);
  const active = boards.find((candidate) => candidate.id === activeId);
  if (!active) {
    if (role === null) return null;
    return (
      <p class="panel">
        {role === 'gm' ? (
          <>
            <a href={withBase('/mapas')}>{GM_EMPTY_LEAD}</a>.
          </>
        ) : (
          PLAYER_EMPTY
        )}
      </p>
    );
  }

  const choose = (id: string) => {
    setPicked(id);
    rememberBoard(browserStorage(), campaignId, id);
  };
  return (
    <div class="table-boards">
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {boards.length > 1 ? (
        <label class="table-board-pick">
          Tablero{' '}
          <select
            class="control"
            value={active.id}
            onChange={(event) => choose(event.currentTarget.value)}
          >
            {boards.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <h2 class="table-board-name">{active.name}</h2>
      )}
      <BoardStage
        key={active.id}
        board={active}
        campaignId={campaignId}
        userId={userId}
        role={role}
      />
    </div>
  );
}
