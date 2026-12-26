import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import {
  boardToFollow,
  chooseBoard,
  readRememberedBoard,
  rememberBoard,
} from '../../application/board/table/boardChoice';
import {
  activatedMessage,
  deletedBoardMessage,
  NO_GROUP_BOARD_MESSAGE,
} from '../../application/board/table/tableMessages';
import type { CampaignRole } from '../../application/campaign/CampaignAccess';
import type { Seat } from '../../application/campaign/CampaignSeats';
import type { CombatView } from '../../application/combat/CombatGateway';
import { withBase } from '../../application/navigation/paths';
import { browserStorage } from '../../application/shared/storage';
import { askEvery, changesBoardList } from '../../application/table/noticeRules';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { BarColors } from '../../domain/campaign/barColors';
import type { DistanceUnit } from '../../domain/campaign/distanceUnit';
import type { TurnActs } from '../combat/useCombat';
import { useServices } from '../services/ServicesProvider';
import type { BoardChoice } from './BoardMenu';
import { BoardStage, REFRESH_MS } from './BoardStage';
import type { BoardOverlay } from './boardFrame';
import { opensWide } from './opensWide';
import type { Blows } from './useHeldHitPoints';
import { useLiveRefresh } from './useLiveRefresh';
import { useRefreshWhileVisible } from './useRefreshWhileVisible';
import type { Aim } from './useTableControl';

export const GM_EMPTY_LEAD = 'Lleva un mapa a la mesa desde tu biblioteca';
export const PLAYER_EMPTY = 'El máster aún no ha preparado la mesa.';

type Props = {
  campaignId: string;
  /** Null until known. */
  role: CampaignRole | null;
  userId: string;
  unit: DistanceUnit;
  /** Null until known. */
  gmId: string | null;
  barColors: BarColors;
  overlay?: BoardOverlay | undefined;
  blows?: Blows | undefined;
  onShown?: ((shown: boolean) => void) | undefined;
  tableSeats?: readonly Seat[] | undefined;
  onTokens?: ((tokens: readonly BoardToken[]) => void) | undefined;
  onCellFeet?: ((feet: number) => void) | undefined;
  onSelected?: ((tokenId: string | null) => void) | undefined;
  onLookingFrom?: ((viewer: string) => void) | undefined;
  /** Null while the table cannot tell yet. */
  opening: string | null;
  onBoards?: ((boards: readonly BoardSummary[]) => void) | undefined;
  /** Null while there is nothing to choose. */
  onChoice?: ((choice: BoardChoice | null) => void) | undefined;
  /** `seq` tells one trip from the next. */
  arrival?: { boardId: string; seq: number } | null | undefined;
  /** Replaces the way to the library while there is no board. */
  start?: ComponentChildren | undefined;
  onSheet?: ((token: BoardToken) => void) | undefined;
  combat?: CombatView | null | undefined;
  turnActs?: TurnActs | null | undefined;
  /** While set, a tap on a creature chooses the target of an attack. */
  aim?: Aim | null | undefined;
};

export function TableBoard({
  campaignId,
  role,
  userId,
  unit,
  gmId,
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
  onBoards,
  onChoice,
  arrival,
  start,
  onSheet,
  combat,
  turnActs,
  aim,
}: Props) {
  const { board } = useServices();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState(() => readRememberedBoard(browserStorage(), campaignId));
  const read = useRef({ boards, picked });
  read.current = { boards, picked };
  const [piecesOpen, setPiecesOpen] = useState(opensWide);
  const [activating, setActivating] = useState(false);
  const [said, setSaid] = useState('');
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const focusNext = useRef(false);

  // The pressed button is gone once its board is active: the keyboard goes on from the notice, not the top of the page.
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    noticeRef.current?.focus();
  });

  const choose = (id: string) => {
    setPicked(id);
    setSaid('');
    rememberBoard(browserStorage(), campaignId, id);
  };

  const load = useCallback(async () => {
    const reply = await board.listBoards(campaignId);
    if (reply.ok) {
      const follows = boardToFollow(read.current.boards ?? [], reply.value, read.current.picked);
      if (follows !== null) {
        setPicked(follows);
        rememberBoard(browserStorage(), campaignId, follows);
      }
      setBoards(reply.value);
      setError(null);
    } else {
      setError(boardFailureMessage(reply));
    }
  }, [board, campaignId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (boards) onBoards?.(boards);
  }, [boards]);
  useEffect(() => {
    if (!arrival) return;
    choose(arrival.boardId);
    load();
  }, [arrival?.seq]);
  const link = useLiveRefresh(
    campaignId,
    (notice) =>
      changesBoardList(
        notice,
        (boards ?? []).map((known) => known.id),
      ),
    load,
  );
  useRefreshWhileVisible(load, askEvery(link, REFRESH_MS));

  const activate = async (summary: BoardSummary) => {
    if (activating) return;
    setActivating(true);
    setSaid('');
    const reply = await board.activate(summary.id);
    if (reply.ok) {
      await load();
      focusNext.current = true;
      setSaid(activatedMessage(summary.name));
    } else {
      setError(boardFailureMessage(reply));
    }
    setActivating(false);
  };

  const deleted = async (gone: BoardSummary) => {
    await load();
    focusNext.current = true;
    setSaid(deletedBoardMessage(gone.name, gone.active));
  };

  const isGm = role === 'gm';
  const shownId = boards && chooseBoard(boards, picked, isGm);
  const shown = boards?.find((candidate) => candidate.id === shownId);
  useEffect(() => {
    onChoice?.(isGm && boards && shown ? { boards, shown, choose, deleted } : null);
  }, [boards, shown, isGm]);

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

  if (role === null) return null;
  const notice = (
    <p class="form-note table-board-notice" role="status" tabIndex={-1} ref={noticeRef}>
      {said}
    </p>
  );
  if (!shown) {
    if (isGm && start) {
      return (
        <>
          {notice}
          <div class="panel">{start}</div>
        </>
      );
    }
    return (
      <>
        {isGm ? notice : null}
        <p class="panel">
          {isGm ? (
            <>
              <a href={withBase('/mapas')}>{GM_EMPTY_LEAD}</a>.
            </>
          ) : (
            PLAYER_EMPTY
          )}
        </p>
      </>
    );
  }

  const stage =
    opening === null ? (
      <p class="panel" role="status">
        Abriendo el tablero…
      </p>
    ) : (
      <BoardStage
        key={shown.id}
        board={shown}
        campaignId={campaignId}
        userId={userId}
        role={role}
        unit={unit}
        gmId={gmId}
        barColors={barColors}
        overlay={overlay}
        blows={blows}
        onShown={onShown}
        tableSeats={tableSeats}
        onTokens={onTokens}
        onCellFeet={onCellFeet}
        onSelected={onSelected}
        onLookingFrom={onLookingFrom}
        opening={opening}
        onSheet={onSheet}
        combat={combat}
        turnActs={turnActs}
        aim={aim}
        piecesOpen={piecesOpen}
        onPiecesOpen={setPiecesOpen}
      />
    );
  return (
    <div class="table-boards">
      {error ? (
        <p class="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {!isGm ? (
        <h2 class="table-board-name">{shown.name}</h2>
      ) : shown.active ? null : (
        <div class="table-board-head">
          <p class="table-board-active">
            Estás viendo «{shown.name}»:{' '}
            {boards.some((candidate) => candidate.active)
              ? 'el grupo juega en otro tablero.'
              : 'el grupo no juega en ningún tablero.'}
          </p>
          <button
            type="button"
            class="button"
            aria-disabled={activating ? 'true' : undefined}
            onClick={() => activate(shown)}
          >
            Llevar al grupo aquí
          </button>
        </div>
      )}
      {isGm && !boards.some((candidate) => candidate.active) ? (
        <p class="table-board-none">{NO_GROUP_BOARD_MESSAGE}</p>
      ) : null}
      {notice}
      {stage}
    </div>
  );
}
