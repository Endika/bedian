import { useState } from 'preact/hooks';
import type { BoardSummary } from '../../application/board/BoardGateway';
import { boardFailureMessage } from '../../application/board/boardMessages';
import { deleteBoardQuestion } from '../../application/board/table/tableMessages';
import { ConfirmDialog } from '../pages/characters/ConfirmDialog';
import { useServices } from '../services/ServicesProvider';
import '../pages/characters/sheet/sheet.css';

type Props = {
  readonly board: BoardSummary;
  /** Whether a combat is on at the table, which is always on the board the group plays on. */
  readonly combatOn: boolean;
  /** Called once the board is gone, before the table reads its boards again. */
  readonly onDeleted: (board: BoardSummary) => void;
};

/** The control that deletes a board of the table, with the question that says what goes and what stays. */
export function DeleteBoard({ board, combatOn, onDeleted }: Props) {
  const services = useServices();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const question = deleteBoardQuestion(
    { name: board.name, active: board.active, hasSource: Boolean(board.sourceMapId) },
    board.active && combatOn,
  );

  const confirm = async () => {
    setBusy(true);
    const reply = await services.board.deleteBoard(board.id);
    setBusy(false);
    if (reply.ok) onDeleted(board);
    else setError(boardFailureMessage(reply));
  };

  return (
    <>
      <button
        type="button"
        class="button button-quiet"
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
      >
        {question.buttonLabel}
      </button>
      {asking ? (
        <ConfirmDialog
          id={`delete-board-${board.id}`}
          title={question.title}
          body={question.body}
          confirmLabel={question.confirmLabel}
          cancelLabel={question.cancelLabel}
          busy={busy}
          error={error}
          onConfirm={confirm}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </>
  );
}
